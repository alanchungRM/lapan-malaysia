// Experimental nationwide near-side slip-road verification. Hybrid
// Car routes only, at most one candidate per plan, never bypass a protected
// manual correction. Uses the existing bundled OSM signal index and Valhalla.
let junctionSignalGrid;
function junctionSignals(){
 if(junctionSignalGrid)return junctionSignalGrid;
 junctionSignalGrid=new Map();
 try{
  const points=JSON.parse(assets['/signals.json'].body).points;
  for(const p of points){const k=Math.floor(p[0]*200)+','+Math.floor(p[1]*200);if(!junctionSignalGrid.has(k))junctionSignalGrid.set(k,[]);junctionSignalGrid.get(k).push(p)}
 }catch{/* No bundled signals: leave the automatic feature inactive. */}
 return junctionSignalGrid;
}
function junctionNearSignal(point,fixture=null){
 if(fixture)return fixture.some(p=>hybridDistance(p,point)<=55);
 const grid=junctionSignals(),x=Math.floor(point[0]*200),y=Math.floor(point[1]*200);
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if((grid.get((x+i)+','+(y+j))||[]).some(p=>hybridDistance(p,point)<=55))return true;
 return false;
}
const junctionHeading=(a,b)=>(Math.atan2((b[0]-a[0])*Math.cos(a[1]*Math.PI/180),b[1]-a[1])*180/Math.PI+360)%360;
const junctionAngle=(a,b)=>(b-a+540)%360-180;
function junctionRoadNames(step){
 const clean=value=>String(value||'').toLowerCase().replace(/\bjln\b/g,'jalan').replace(/[^a-z0-9]/g,'');
 return new Set([step?.street,...(Array.isArray(step?.roadNumbers)?step.roadNumbers:[])].map(clean).filter(Boolean));
}
function junctionNamesMatch(expected,names){
 if(!Array.isArray(names))return false;
 const actual=junctionRoadNames({roadNumbers:names});return [...actual].some(name=>expected.has(name));
}
function junctionAnchor(coords,offsets,at){
 let i=0,j=offsets.length-1;
 while(i+1<j){const mid=(i+j)>>1;if(offsets[mid]<=at)i=mid;else j=mid;}
 return {i,at,point:hybridPointAt(coords,offsets,at)};
}
function junctionCandidate(route,protectedRanges=[],signalFixture=null){
 if(route.legs?.length!==1||protectedRanges===null)return null;
 const points=route.legs[0].points,steps=route.guidance?.instructions;
 if(!Array.isArray(points)||points.length<5||points.length>1800||!Array.isArray(steps))return null;
 const coords=points.map(p=>[p.longitude,p.latitude]),offsets=hybridMeasures(coords);
 if(offsets.at(-1)>25000)return null;
 for(let i=1;i<steps.length-1;i++){
  const prev=steps[i-1],turn=steps[i],next=steps[i+1],t=offsets[turn.pointIndex];
  if(turn.maneuver!=='TURN_LEFT'||!Number.isFinite(t)||!coords[turn.pointIndex]||!junctionNearSignal(coords[turn.pointIndex],signalFixture))continue;
  const incoming=junctionRoadNames(prev),outgoing=junctionRoadNames(turn);
  if(!incoming.size||!outgoing.size||[...incoming].some(name=>outgoing.has(name)))continue;
  const before=t-offsets[prev.pointIndex],after=offsets[next.pointIndex]-t;
  if(before<105||after<65)continue;
  const entry=junctionAnchor(coords,offsets,t-Math.min(175,before-8)),exit=junctionAnchor(coords,offsets,t+Math.min(100,after-8));
  const head=entry.i,tail=exit.i+1;
  if(head<prev.pointIndex||tail>next.pointIndex||head>=turn.pointIndex||tail<=turn.pointIndex)continue;
  if(protectedRanges.some(p=>p.start<tail&&p.end>head))continue;
  if((route.sections||[]).some(s=>s.endPointIndex>head&&s.startPointIndex<tail&&(s.sectionType==='TOLL'||s.simpleCategory==='ROAD_CLOSURE')))continue;
  const inHeading=junctionHeading(entry.point,hybridPointAt(coords,offsets,entry.at+18));
  const outHeading=junctionHeading(hybridPointAt(coords,offsets,exit.at-18),exit.point);
  const change=junctionAngle(inHeading,outHeading);
  if(change>-45||change<-145)continue;
  const window=[entry.point,...coords.slice(head+1,tail),exit.point];
  if(window.length>100)continue;
  return {i,prev,turn,next,coords,offsets,head,tail,entry,exit,window,incoming,outgoing,inHeading,outHeading};
 }
 return null;
}
function junctionGap(point,coords){
 let best=Infinity;
 for(let i=1;i<coords.length;i++){
  const a=coords[i-1],b=coords[i],cos=Math.cos(point[1]*Math.PI/180),x=(a[0]-point[0])*cos,y=a[1]-point[1],dx=(b[0]-a[0])*cos,dy=b[1]-a[1],t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
  best=Math.min(best,Math.hypot(x+t*dx,y+t*dy)*111320);
 }
 return best;
}
function junctionClose(a,b,limit){
 const samples=hybridSamples(a,hybridMeasures(a),8,600);
 return !!samples&&samples.every(p=>junctionGap(p,b)<=limit);
}
// First check that the proposed local route is measurably shorter, remains
// inside this junction, retains the same entry/exit headings and makes exactly
// one ordinary left maneuver. No detour, U-turn, roundabout, ramp or ferry.
function junctionAlternative(candidate,trip){
 try{
  const summary=trip?.summary,leg=trip?.legs?.[0],m=leg?.maneuvers;
  if(trip?.status!==0||trip.units!=='kilometers'||trip.legs.length!==1||summary?.has_toll!==false||summary?.has_ferry!==false||summary?.has_time_restrictions!==false||!Array.isArray(m)||m.length!==3)return null;
  if(![1,2,3].includes(m[0].type)||![14,15,16].includes(m[1].type)||![4,5,6].includes(m[2].type)||m.some(s=>s.travel_mode!=='drive'||s.travel_type!=='car'))return null;
  if(!junctionNamesMatch(candidate.incoming,m[0].street_names)||!junctionNamesMatch(candidate.outgoing,m[1].street_names))return null;
  const shape=decodeValhallaShape(leg.shape),offsets=hybridMeasures(shape),length=offsets.at(-1),old=candidate.exit.at-candidate.entry.at;
  if(shape.length<4||shape.length>150||old-length<12||old-length>Math.min(130,old*.45)||length<70||length>300)return null;
  if(hybridDistance(shape[0],candidate.entry.point)>8||hybridDistance(shape.at(-1),candidate.exit.point)>8)return null;
  if(Math.abs(junctionAngle(candidate.inHeading,junctionHeading(shape[0],hybridPointAt(shape,offsets,Math.min(18,length)))))>25||
     Math.abs(junctionAngle(candidate.outHeading,junctionHeading(hybridPointAt(shape,offsets,length-18),shape.at(-1))))>25)return null;
  if(!junctionClose(shape,candidate.window,65)||!junctionClose(candidate.window,shape,65))return null;
  const index=m[1].begin_shape_index;
  if(m[0].begin_shape_index!==0||m[2].begin_shape_index!==shape.length-1||!Number.isInteger(index)||index<=0||index>=shape.length-1||m[0].end_shape_index!==index||m[1].end_shape_index!==shape.length-1)return null;
  const earlier=candidate.offsets[candidate.turn.pointIndex]-candidate.entry.at-offsets[index];
  if(earlier<18||earlier>155||offsets[index]<8||length-offsets[index]<20)return null;
  return {shape,offsets,index};
 }catch{return null;}
}
// Independently verify the actual routable edge types and legal traversal.
// A real Valhalla /trace_attributes response identifies road / turn_channel /
// road, with forward traversal and named matching approach/exit roads.
function junctionVerify(candidate,alternative,data){
 try{
  const traced=decodeValhallaShape(data.shape),edges=data.edges;
  if(!Array.isArray(edges)||edges.length<3||edges.length>30||traced.length>160)return null;
  if(hybridDistance(traced[0],alternative.shape[0])>4||hybridDistance(traced.at(-1),alternative.shape.at(-1))>4||!junctionClose(traced,alternative.shape,4)||!junctionClose(alternative.shape,traced,4))return null;
  const classes=new Set(['primary','secondary','tertiary']);
  if(edges.some((e,i)=>!Number.isSafeInteger(e.way_id)||e.way_id<=0||!classes.has(e.road_class)||e.travel_mode!=='drive'||e.vehicle_type!=='car'||e.drive_on_right!==false||e.toll!==false||e.unpaved!==false||e.roundabout!==false||e.internal_intersection!==false||
    !['road','turn_channel'].includes(e.use)||!['forward','both'].includes(e.traversability)||!Number.isInteger(e.begin_shape_index)||!Number.isInteger(e.end_shape_index)||e.begin_shape_index!==(i?edges[i-1].end_shape_index:0)||e.end_shape_index<=e.begin_shape_index||e.end_shape_index>=traced.length))return null;
  if(edges.at(-1).end_shape_index!==traced.length-1)return null;
  const first=edges.findIndex(e=>e.use==='turn_channel'),last=edges.findLastIndex(e=>e.use==='turn_channel');
  if(first<=0||last>=edges.length-1||edges.slice(first,last+1).some(e=>e.use!=='turn_channel'||e.traversability!=='forward'))return null;
  if(!edges.slice(0,first).every(e=>junctionNamesMatch(candidate.incoming,e.names))||!edges.slice(last+1).every(e=>junctionNamesMatch(candidate.outgoing,e.names)))return null;
  const start=edges[first].begin_shape_index,end=edges[last].end_shape_index,measures=hybridMeasures(traced),linkLength=measures[end]-measures[start];
  if(linkLength<12||linkLength>180||hybridDistance(traced[start],alternative.shape[alternative.index])>8)return null;
  if(globalThis.LapanRoadRestrictions.blocked(traced)||globalThis.LapanRoadRestrictions.blockedDelimaThrough?.(traced))return null;
  return {wayIds:[...new Set(edges.slice(first,last+1).map(e=>e.way_id))]};
 }catch{return null;}
}
function junctionSplice(route,candidate,alt,proof){
 const {head,tail,entry,exit,coords,offsets,prev,turn,next,i}=candidate,raw=route.legs[0].points;
 const shape=alt.shape.map(p=>p.slice());shape[0]=entry.point;shape[shape.length-1]=exit.point;
 if(!junctionClose(shape,alt.shape,8))return route;
 const replacement=shape.map(([longitude,latitude])=>({longitude,latitude}));
 const first=head+1,shift=first+replacement.length-tail,points=[...raw.slice(0,head+1),...replacement,...raw.slice(tail)];
 const updated=points.map(p=>[p.longitude,p.latitude]);
 if(globalThis.LapanRoadRestrictions.blocked(updated)||globalThis.LapanRoadRestrictions.blockedDelimaThrough?.(updated))return route;
 const distanceDelta=Math.round(hybridMeasures([coords[head],...shape,coords[tail]]).at(-1)-(offsets[tail]-offsets[head]));
 if(distanceDelta>-10||distanceDelta<-130)return route;
 const before=(entry.at-offsets[prev.pointIndex])/(offsets[turn.pointIndex]-offsets[prev.pointIndex]),after=(exit.at-offsets[turn.pointIndex])/(offsets[next.pointIndex]-offsets[turn.pointIndex]);
 if(![before,after].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return route;
 const entryOffset=prev.routeOffsetInMeters+before*(turn.routeOffsetInMeters-prev.routeOffsetInMeters),entryTime=prev.travelTimeInSeconds+before*(turn.travelTimeInSeconds-prev.travelTimeInSeconds),exitTime=turn.travelTimeInSeconds+after*(next.travelTimeInSeconds-turn.travelTimeInSeconds);
 const localOffsets=hybridMeasures(shape),turnOffset=Math.round(entryOffset+localOffsets[alt.index]),turnTime=Math.round(entryTime+(exitTime-entryTime)*localOffsets[alt.index]/localOffsets.at(-1));
 if(turnOffset<prev.routeOffsetInMeters||turnOffset>next.routeOffsetInMeters+distanceDelta||turnTime<prev.travelTimeInSeconds||turnTime>next.travelTimeInSeconds)return route;
 const instructions=route.guidance.instructions,sections=(route.sections||[]).flatMap(s=>{
  const a=s.startPointIndex,b=s.endPointIndex;if(!Number.isInteger(a)||!Number.isInteger(b))return [];
  if(b<=head)return [s];if(a>=tail)return [{...s,startPointIndex:a+shift,endPointIndex:b+shift}];
  const kept=[];if(a<head)kept.push({...s,endPointIndex:head});if(b>tail)kept.push({...s,startPointIndex:tail+shift,endPointIndex:b+shift});return kept;
 });
 const both=[...candidate.window,...shape],xs=both.map(p=>p[0]),ys=both.map(p=>p[1]),pad=.00010;
 const correction={wayIds:proof.wayIds,bounds:{west:Math.min(...xs)-pad,east:Math.max(...xs)+pad,south:Math.min(...ys)-pad,north:Math.max(...ys)+pad}};
 return {...route,generalJunction:correction,legs:[{...route.legs[0],points}],summary:{...route.summary,lengthInMeters:route.summary.lengthInMeters+distanceDelta},
  guidance:{...route.guidance,instructions:[...instructions.slice(0,i),{...turn,pointIndex:first+alt.index,point:replacement[alt.index],routeOffsetInMeters:turnOffset,travelTimeInSeconds:turnTime,message:''},...instructions.slice(i+1).map(s=>({...s,pointIndex:s.pointIndex+shift,routeOffsetInMeters:s.routeOffsetInMeters+distanceDelta}))]},sections};
}
async function junctionFetch(env,endpoint,path,payload,deadline){
 const wait=Math.max(0,hybridNext-Date.now());
 if(wait>1500||deadline-Date.now()-wait<900||valhallaPending.size||Date.now()<valhallaPauseUntil)return null;
 if(wait)await new Promise(resolve=>setTimeout(resolve,wait+5));
 if(Date.now()<Math.max(hybridNext,valhallaPauseUntil)||valhallaPending.size||deadline-Date.now()<900)return null;
 const url=new URL(endpoint);url.pathname=url.pathname.replace(/\/route$/,'/'+path);
 hybridNext=Date.now()+1500;
 const response=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json','X-Client-Id':env.LAPAN_CLIENT_ID||'lapan-navigation'},body:JSON.stringify(payload),redirect:'manual',signal:AbortSignal.timeout(Math.max(1,deadline-Date.now()))});
 if(response.status===429)hybridNext=Date.now()+Math.max(30000,Math.min(300000,(Number(response.headers.get('Retry-After'))||60)*1000));
 if(!response.ok||response.status>=300)return null;
 const text=await response.text();if(text.length>200000)return null;
 return JSON.parse(text);
}
async function enhanceGeneralJunction(env,route,body,protectedRanges,deadline,signalFixture=null){
 const unchanged={route,attempted:false,status:'not-eligible'};
 if(!['production','staging'].includes(env.LAPAN_ENVIRONMENT)||env.TOMTOM_GEOMETRY_MODE!=='hybrid'||body.vehicle==='motorcycle')return unchanged;
 const candidate=junctionCandidate(route,protectedRanges,signalFixture),endpoint=valhallaEndpoint(env);
 if(!candidate||!endpoint||hybridBusy||Date.now()<Math.max(hybridNext,valhallaPauseUntil)||valhallaPending.size)return unchanged;
 hybridBusy=true;
 try{
  const loc=(point,heading)=>({lon:point[0],lat:point[1],heading:Math.round(heading),heading_tolerance:30,search_cutoff:12,radius:8});
  const polygons=globalThis.LapanRoadRestrictions.list().map(({west,east,south,north})=>[[west,south],[east,south],[east,north],[west,north],[west,south]]);
  const data=await junctionFetch(env,endpoint,'route',{locations:[loc(candidate.entry.point,candidate.inHeading),loc(candidate.exit.point,candidate.outHeading)],costing:'auto',units:'kilometers',alternates:0,costing_options:{auto:{use_tolls:0,exclude_tolls:true,use_ferry:0}},...(polygons.length?{exclude_polygons:polygons}:{})},deadline);
  const alternative=junctionAlternative(candidate,data?.trip);
  if(!alternative)return {route,attempted:true,status:data?'no-verified-alternative':'unavailable'};
  const attributes=['shape',...['names','way_id','use','road_class','traversability','begin_shape_index','end_shape_index','toll','unpaved','roundabout','internal_intersection','drive_on_right','travel_mode','vehicle_type'].map(k=>'edge.'+k)];
  const trace=hybridTrace(alternative.shape);if(!trace)return {route,attempted:true,status:'unverified'};
  const result=await junctionFetch(env,endpoint,'trace_attributes',{shape:trace.map(([lon,lat])=>({lon,lat})),costing:'auto',shape_match:'map_snap',trace_options:{search_radius:8,gps_accuracy:3},filters:{action:'include',attributes}},deadline);
  const proof=result&&junctionVerify(candidate,alternative,result);
  if(!proof)return {route,attempted:true,status:'unverified'};
  const corrected=junctionSplice(route,candidate,alternative,proof);
  return {route:corrected,attempted:true,status:corrected===route?'unverified':'applied'};
 }catch{return {route,attempted:true,status:'unavailable'}}finally{hybridBusy=false;}
}
