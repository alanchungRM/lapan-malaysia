(function(root){
  'use strict';
  // Web browser only. Store coarse corridor samples for explicitly opted-in,
  // completed drives. Never send a trace or preferred-route ID to the server.
  const KEY='lapan-web-preferred-routes-v1', AGE=90*86400000, LIMIT=12, GRID=4000, SPACING=120, MAX_POINTS=600;
  const good=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=.8&&p[0]<=7.6&&p[1]>=99&&p[1]<=120;
  const quant=p=>p.map(n=>Math.round(n*GRID)/GRID);
  const distance=(a,b)=>Math.hypot((a[0]-b[0])*111320,(a[1]-b[1])*111320*Math.cos(a[0]*Math.PI/180));
  function preferences(j){return {vehicle:j?.vehicle==='motorcycle'?'motorcycle':'car',avoidTolls:j?.avoidTolls===true}}
  function samePrefs(a,b){return a.vehicle===b.vehicle&&a.avoidTolls===b.avoidTolls}
  function destination(j){const d=j?.destination;return Array.isArray(d)?[Number(d[1]),Number(d[2])]:null}
  function validEntry(r,now){
    return r&&Number.isFinite(r.savedAt)&&r.savedAt<=now&&now-r.savedAt<=AGE&&good(r.origin)&&good(r.destination)&&
      Array.isArray(r.points)&&r.points.length>=4&&r.points.length<=MAX_POINTS&&r.points.every(good)&&['car','motorcycle'].includes(r.vehicle)&&typeof r.avoidTolls==='boolean';
  }
  function read(storage,now=Date.now()){
    try{
      const raw=storage.getItem(KEY),parsed=JSON.parse(raw||'[]');
      const clean=(Array.isArray(parsed)?parsed:[]).filter(r=>validEntry(r,now)).sort((a,b)=>b.savedAt-a.savedAt).slice(0,LIMIT);
      if(raw&&JSON.stringify(clean)!==raw)storage.setItem(KEY,JSON.stringify(clean));
      return clean;
    }catch(_){return []}
  }
  function clear(storage){try{storage.removeItem(KEY);return true}catch(_){return false}}
  function begin(journey){
    const dest=destination(journey);
    return good(dest)?{destination:quant(dest),...preferences(journey),points:[],last:null,time:0,broken:false}:null;
  }
  function sample(run,p,now=Date.now()){
    const c=p?.coords,t=p?.timestamp;
    if(!run||run.broken||!c||!Number.isFinite(t)||t<=run.time||t>now+1000||now-t>15000||
       !Number.isFinite(c.accuracy)||c.accuracy>40||c.accuracy<0)return;
    const point=[c.latitude,c.longitude];if(!good(point))return;
    if(run.last){
      const gap=(t-run.time)/1000,d=distance(point,run.last);
      // Ignore isolated jumps. A long unsampled movement means that the actual
      // roads travelled are unknown, so do not save a misleading route.
      if(gap>120&&d>700){run.broken=true;return}
      if(d>Math.max(180,gap*65+100))return;
    }
    run.last=point;run.time=t;
    if(!run.points.length||distance(run.points.at(-1),point)>=SPACING){
      run.points.push(quant(point));
      if(run.points.length>MAX_POINTS){
        run.points=run.points.filter((_,i)=>i%2===0||i===run.points.length-1);
      }
    }
  }
  function finish(run,storage,now=Date.now()){
    if(!run||run.broken||!run.last||now-run.time>15000||distance(run.last,run.destination)>180)return false;
    let points=run.points.slice();
    if(points.length&&distance(points.at(-1),run.last)>40)points.push(quant(run.last));
    if(points.length<4||points.length>MAX_POINTS||distance(points[0],run.destination)<500)return false;
    const record={savedAt:now,origin:points[0],destination:run.destination,vehicle:run.vehicle,avoidTolls:run.avoidTolls,points};
    try{
      const old=read(storage,now).filter(r=>!(samePrefs(r,record)&&distance(r.origin,record.origin)<=350&&distance(r.destination,record.destination)<=250));
      storage.setItem(KEY,JSON.stringify([record,...old].slice(0,LIMIT)));
      return true;
    }catch(_){return false}
  }
  // Match ordered, coarse GPS samples to the *fresh provider's* actual
  // geometry; never build navigation geometry or inject waypoints from memory.
  function nearest(point,line,start){
    const scale=111320,cos=Math.cos(point[0]*Math.PI/180);
    let best=Infinity,index=-1;
    for(let i=Math.max(0,start-2);i<line.length-1;i++){
      const a=line[i],b=line[i+1];
      if(!a||!b)continue;
      const ax=(a[1]-point[0])*scale,ay=(a[0]-point[1])*scale*cos,
        bx=(b[1]-point[0])*scale,by=(b[0]-point[1])*scale*cos,dx=bx-ax,dy=by-ay;
      const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
      const d=Math.hypot(ax+t*dx,ay+t*dy);
      if(d<best){best=d;index=i}
    }
    return {distance:best,index};
  }
  function score(entry,route){
    const line=route?.geometry?.coordinates;
    if(!Array.isArray(line)||line.length<2||!line.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])))return Infinity;
    if(distance(entry.origin,[line[0][1],line[0][0]])>450||
       distance(entry.destination,[line.at(-1)[1],line.at(-1)[0]])>350)return Infinity;
    const samples=entry.points.filter((_,i)=>i%Math.max(1,Math.floor(entry.points.length/64))===0||i===entry.points.length-1);
    let start=0,sum=0,matched=0;
    for(const point of samples){
      const hit=nearest(point,line,start);
      if(hit.index<0)return Infinity;
      if(hit.distance<=100){matched++;start=Math.max(start,hit.index)}
      sum+=Math.min(hit.distance,500);
    }
    const average=sum/samples.length;
    return matched/samples.length>=.85&&average<=80?average:Infinity;
  }
  function match(storage,origin,journey,routes,now=Date.now()){
    const dest=destination(journey);if(!good(origin)||!good(dest)||!Array.isArray(routes))return -1;
    const prefs=preferences(journey);
    const entry=read(storage,now).find(r=>samePrefs(r,prefs)&&distance(r.origin,origin)<=350&&distance(r.destination,dest)<=250);
    if(!entry)return -1;
    let best=-1,value=Infinity;
    routes.forEach((r,i)=>{
      // Only live provider-validated choices may be labelled remembered.
      // Basic fallback routes without closure validation are not promoted.
      if(!['TomTom','HERE'].includes(r?.provider)||!Number.isFinite(Date.parse(r.closureCheckedAt))||Math.abs(now-Date.parse(r.closureCheckedAt))>120000)return;
      const n=score(entry,r);
      if(n<value){value=n;best=i}
    });
    return best;
  }
  const api={begin,sample,finish,match,read,clear,KEY,AGE};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.LapanRouteMemory=api;
})(typeof window==='object'?window:globalThis);
