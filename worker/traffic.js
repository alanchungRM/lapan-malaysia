function refreshTrafficSections(route,points){
 const result=[];let budget=20000;
 for(const s of (Array.isArray(route.sections)?route.sections:[]).slice(0,2000)){
  const a=s.startPointIndex,b=s.endPointIndex;
  if(s.sectionType!=='TRAFFIC'||s.simpleCategory!=='JAM'||![a,b].every(Number.isInteger)||a<0||b>=points.length||b<=a)continue;
  const severity=s.magnitudeOfDelay===3?'heavy':[1,2].includes(s.magnitudeOfDelay)?'moderate':null;
  if(!severity)continue;
  const coordinates=points.slice(a,b+1);
  if(coordinates.length>budget||!coordinates.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=99&&p[0]<=120&&p[1]>=.8&&p[1]<=7.6))continue;
  budget-=coordinates.length;result.push({severity,geometry:{type:'LineString',coordinates}});
 }
 return result;
}
let trafficProviderPauseUntil=0;
// Server-only TomTom route reassessment. Never include API keys in client assets.
const trafficPending=new Map(),trafficCache=new Map(),trafficClients=new Map();let trafficInFlight=0;
const geoDistance=(a,b)=>Math.hypot((b[0]-a[0])*Math.cos((a[1]+b[1])*Math.PI/360),b[1]-a[1])*111320;
function routeGap(p,coords){let best=Infinity;const cos=Math.cos(p[1]*Math.PI/180);for(let i=0;i<coords.length-1;i++){const a=coords[i],b=coords[i+1],ax=(a[0]-p[0])*cos,ay=a[1]-p[1],dx=(b[0]-a[0])*cos,dy=b[1]-a[1],t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(ax+t*dx,ay+t*dy)*111320)}return best}
// On a hybrid slip-road correction, a TomTom reconstruction can
// return to the original signal junction. Do not paint its congestion on the
// separate slip road; keep only traffic edges outside the corrected corridor.
function kebunSlipTrafficFilter(coords,reconstructed,sections){
 if(typeof kebunSlipPath==='undefined')return {sections,unverified:false};
 const expected=kebunSlipPath.slice(2,6).filter(marker=>coords.some(p=>p[0]===marker[0]&&p[1]===marker[1]));
 if(!expected.length||expected.every(marker=>routeGap(marker,reconstructed)<=8))return {sections,unverified:false};
 const outside=(a,b)=>Math.max(a[0],b[0])<101.50550||Math.min(a[0],b[0])>101.50700||Math.max(a[1],b[1])<2.97930||Math.min(a[1],b[1])>2.98010;
 const safe=sections.flatMap(section=>{
  const result=[];let run=[];
  const flush=()=>{if(run.length>1)result.push({...section,geometry:{type:'LineString',coordinates:run}});run=[]};
  const points=section.geometry.coordinates;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i];
   if(outside(a,b)){if(!run.length)run.push(a);run.push(b)}else flush();
  }
  flush();return result;
 });
 return {sections:safe,unverified:true};
}
export async function trafficETA(request,env={}){
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}}),u=new URL(request.url);
if(request.method!=='POST')return json({error:'POST required'},405);
if(request.headers.get('origin')&&request.headers.get('origin')!==u.origin)return json({error:'Origin not allowed'},403);

if(env.TOMTOM_ROUTING_DISABLED==='true')return json({error:'TomTom traffic refresh is disabled for OSRM staging tests.'},503);
if(!env.TOMTOM_API_KEY)return json({error:'Traffic service is not configured. Road estimate remains available.'},503);
let coords,vehicle;try{const raw=await request.text();if(raw.length>1000000)throw Error();const body=JSON.parse(raw);coords=body.coordinates;vehicle=body.vehicle||'car';if(!['car','motorcycle'].includes(vehicle))throw Error();if(!Array.isArray(coords)||coords.length<2||coords.length>20000||!coords.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=99&&p[0]<=120&&p[1]>=.8&&p[1]<=7.6))throw Error()}catch{return json({error:'Invalid Malaysian route geometry'},400)}
if(globalThis.LapanRoadRestrictions.blocked(coords))return json({error:'This route crosses a reported restriction. Replan your route.'},422);
if(Date.now()<trafficProviderPauseUntil)return json({error:'Traffic refresh temporarily limited. Using road estimate.'},429);
const precision=env.TOMTOM_GEOMETRY_MODE==='original'?'default':'full';
const signature=JSON.stringify([precision,vehicle,coords]),digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature)),key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),cached=trafficCache.get(key);
if(cached&&Date.now()-cached.at<120000)return json(cached.data);
if(trafficPending.has(key))return (await trafficPending.get(key)).clone();
const ip=request.headers.get('cf-connecting-ip')||'anonymous',now=Date.now(),client=trafficClients.get(ip);if(client&&now-client.at<60000&&client.count>=6)return json({error:'Traffic refresh limit reached. Using road estimate.'},429);if(trafficInFlight>=2)return json({error:'Traffic service busy. Using road estimate.'},429);
trafficClients.set(ip,client&&now-client.at<60000?{at:client.at,count:client.count+1}:{at:now,count:1});if(trafficClients.size>1000)trafficClients.delete(trafficClients.keys().next().value);trafficInFlight++;
const work=(async()=>{try{const first=coords[0],last=coords.at(-1),url=new URL(`https://api.tomtom.com/routing/1/calculateRoute/${first[1]},${first[0]}:${last[1]},${last[0]}/json`);for(const [k,v]of Object.entries({key:env.TOMTOM_API_KEY,traffic:'true',departAt:'now',computeTravelTimeFor:'all',sectionType:'traffic',routeRepresentation:'polyline',coordinatePrecision:precision,reconstructionMode:'normal',maxAlternatives:'0',travelMode:vehicle}))url.searchParams.set(k,v);
await globalThis.LapanTomTomUsage?.record(env,'traffic_refresh');const response=await fetch(url.toString(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...(globalThis.LapanRoadRestrictions.avoidAreas().rectangles.length?{avoidAreas:globalThis.LapanRoadRestrictions.avoidAreas()}:{}),supportingPoints:coords.map(p=>({latitude:p[1],longitude:p[0]}))}),signal:AbortSignal.timeout(18000)});
if(response.status===429)trafficProviderPauseUntil=Date.now()+Math.max(30,Math.min(300,Number(response.headers.get('Retry-After'))||60))*1000;
if(!response.ok)return json({error:response.status===401||response.status===403?'Traffic key access is unavailable. Using road estimate.':response.status===429?'Traffic allowance or request limit reached. Using road estimate.':'Traffic provider unavailable. Using road estimate.'},502);
const result=await response.json(),route=result.routes?.[0],s=route?.summary,seconds=s?.liveTrafficIncidentsTravelTimeInSeconds??s?.travelTimeInSeconds,delaySeconds=s?.trafficDelayInSeconds??0;
if(!Number.isFinite(seconds)||seconds<0||seconds>604800||!Number.isFinite(delaySeconds)||delaySeconds<0)throw Error();
const points=(route.legs||[]).flatMap(l=>(l.points||[]).map(p=>[p.longitude,p.latitude]));if(points.length<2||globalThis.LapanRoadRestrictions.blocked(points))throw Error();let misses=0,samples=0;const stride=Math.max(1,Math.floor(points.length/60));for(let i=0;i<points.length;i+=stride){samples++;if(routeGap(points[i],coords)>150)misses++}if(misses>Math.max(1,samples*.05))return json({error:'Traffic route differs from your selected road route. Using road estimate.'},422);
let matchBudget=200;
const trafficSections=refreshTrafficSections(route,points).filter(s=>{const c=s.geometry.coordinates,stride=Math.max(1,Math.ceil(c.length/20)),samples=c.filter((_,i)=>i%stride===0||i===c.length-1);if(samples.length>matchBudget)return false;matchBudget-=samples.length;return samples.every(p=>routeGap(p,coords)<=35)});
const slip=['production','staging'].includes(env.LAPAN_ENVIRONMENT)&&env.TOMTOM_GEOMETRY_MODE==='hybrid'?kebunSlipTrafficFilter(coords,points,trafficSections):{sections:trafficSections,unverified:false};
const data={seconds,delaySeconds:slip.unverified?null:delaySeconds,trafficSections:slip.sections,checkedAt:new Date().toISOString(),source:'TomTom',basis:slip.unverified?'traffic-aware route estimate; slip road traffic unverified':'traffic-aware route estimate'};trafficCache.set(key,{at:Date.now(),data});if(trafficCache.size>100)trafficCache.delete(trafficCache.keys().next().value);return json(data);
}catch{return json({error:'Traffic estimate unavailable. Using road estimate.'},502)}finally{trafficInFlight--}})();trafficPending.set(key,work);try{return (await work).clone()}finally{trafficPending.delete(key)}
}
