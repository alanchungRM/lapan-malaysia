(function(root){
// Bound each provider independently so a stalled live service leaves time for fallback.
async function getJSON(url,options,signal,timeoutMs){
 const ctrl=new AbortController();let timer;
 const cancel=()=>ctrl.abort(signal.reason);
 if(signal?.aborted)throw new DOMException('Routing cancelled','AbortError');
 signal?.addEventListener('abort',cancel,{once:true});
 try{return await Promise.race([
  fetch(url,{...options,signal:ctrl.signal}).then(async r=>({r,d:await r.json()})),
  new Promise((_,reject)=>{timer=setTimeout(()=>{ctrl.abort();reject(new Error('Routing provider timed out'))},timeoutMs)})
 ])}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
// One browser-session entry; never persist route coordinates or journeys.
let lastPlan=null;
const copy=data=>JSON.parse(JSON.stringify(data));
const roadName=value=>typeof value==='string'?value.trim().toLowerCase():'';
const roadRefs=value=>roadName(value).split(';').map(ref=>ref.trim()).filter(Boolean);
function sameRoad(a,b){
 const name=roadName(a.name),refs=roadRefs(a.ref);
 return (name&&name===roadName(b.name))||roadRefs(b.ref).some(ref=>refs.includes(ref));
}
function pointAlong(points,meters){
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[nextX,nextY]=points[i],dx=nextX-x,dy=nextY-y,length=Math.hypot(dx,dy);
  if(length&&meters<=length)return [x+dx*meters/length,y+dy*meters/length];
  meters-=length;
 }
 return null;
}
// A provider can label the entrance to a median crossover as a fork or turn.
// Require a tight reversal onto the same road before overriding that guidance.
function reversesOnSameRoad(previous,step,next){
 const maneuver=step.maneuver;
 if(!['fork','turn','continue'].includes(maneuver?.type)||!/\b(left|right)$/.test(maneuver.modifier)||step.exits)return false;
 const incoming=previous.geometry?.coordinates,outgoing=step.geometry?.coordinates;
 if(!Array.isArray(incoming)||incoming.length<2||!Array.isArray(outgoing)||outgoing.length<2)return false;
 const [lon,lat]=outgoing[0],scale=111320,lonScale=scale*Math.cos(lat*Math.PI/180);
 // At the mapped Pulau Indah crossover, the provider can start the maneuver
 // early and trace the wider connector between the two frontage lanes.
 const route181=part=>roadRefs(part?.ref).includes('181')||
  /^(lebuhraya pulau indah|pulau indah expressway)$/.test(roadName(part?.name));
 const pulauIndah=lon>=101.4196&&lon<=101.42002&&lat>=2.98338&&lat<=2.98381&&
  route181(previous)&&route181(step);
 // Owner-confirmed northbound U-turn at the Delima / Bayu Impian 2 signal.
 const delima=lon>=101.45075&&lon<=101.45088&&lat>=2.97462&&lat<=2.97485;
 const matchesRoad=pulauIndah||sameRoad(previous,step);
 if(!delima&&!matchesRoad)return false;
 // Valhalla can split the crossover and return lane into consecutive steps.
 const returnLane=next?.geometry?.coordinates;
 const split=(delima||(pulauIndah&&route181(next)))&&next&&!next.exits&&
  ['fork','turn','continue','merge'].includes(next.maneuver?.type)&&
  Array.isArray(returnLane)&&returnLane.length>1&&
  returnLane[0][0]===outgoing.at(-1)[0]&&returnLane[0][1]===outgoing.at(-1)[1];
 const maxSide=pulauIndah?55:48,maxStart=pulauIndah?105:60;
 const local=([x,y])=>[(x-lon)*lonScale,(y-lat)*scale];
 const approach=[];
 let length=0;
 for(let i=incoming.length-1;i>=0&&length<20;i--){
  const point=local(incoming[i]),last=approach.at(-1);
  if(last)length+=Math.hypot(point[0]-last[0],point[1]-last[1]);
  approach.push(point);
 }
 if(Math.hypot(...approach[0])>5)return false;
 const before=pointAlong(approach,20);
 if(!before)return false;
 const dx=approach[0][0]-before[0],dy=approach[0][1]-before[1],chord=Math.hypot(dx,dy);
 if(chord<17)return false;
 const delimaApproach=delima&&dy/chord>.8;
 if(!delimaApproach&&!matchesRoad)return false;
 const forward=([x,y])=>(x*dx+y*dy)/chord,side=([x,y])=>(y*dx-x*dy)/chord;
 const path=[];
 length=0;
 for(const points of split?[outgoing,returnLane]:[outgoing]){
  for(const coordinate of points){
   const point=local(coordinate),last=path.at(-1);
   if(last)length+=Math.hypot(point[0]-last[0],point[1]-last[1]);
   path.push(point);
   if(length>=maxStart+25)break;
  }
  if(length>=maxStart+25)break;
 }
 for(let start=0;start<=maxStart;start+=5){
  const a=pointAlong(path,start),b=pointAlong(path,start+25);
  if(!a||!b||forward(a)>(pulauIndah?45:25)||Math.abs(side(a))>maxSide)break;
  if(forward(b)-forward(a)<=-22&&Math.abs(side(b)-side(a))<=10&&Math.abs(side(b))<=maxSide){
   if(delimaApproach&&side(b)>=-28&&side(b)<=-5&&lat+a[1]/scale<2.97490&&lon+b[0]/lonScale>=101.45088)return true;
   if(matchesRoad)return true;
  }
 }
 return false;
}
function correctUTurns(route){
 for(const leg of route.legs||[]){
  const steps=leg.steps||[];
  for(let i=1;i<steps.length;i++){
   const step=steps[i];
   if(reversesOnSameRoad(steps[i-1],step,steps[i+1])){
    step.maneuver={...step.maneuver,type:'turn',modifier:'uturn'};
    step.instruction='';
   }
  }
 }
}
// Bayu Impian 2 has a mapped median crossover before the larger junction.
// Measure the northbound-to-southbound loop between the two carriageways.
const bayuGate=2.97727;
const bayuSouthbound=[101.4509,2.97715];
function bayuLoopMetres(route){
 const coords=route.geometry?.coordinates||[];
 let entered=null,travel=0;
 for(let i=1;i<coords.length;i++){
  const [x,y]=coords[i-1],[nx,ny]=coords[i];
  const length=Math.hypot(nx-x,ny-y)*111320;
  if((y<bayuGate&&ny>=bayuGate)||(y>=bayuGate&&ny<bayuGate)){
   const t=(bayuGate-y)/(ny-y),lon=x+t*(nx-x),at=travel+t*length;
   if(ny>y&&lon>=101.45070&&lon<=101.45083)entered=at;
   if(entered!==null&&ny<y&&lon>=101.45084&&lon<=101.45095)return at-entered;
  }
  travel+=length;
 }
 return null;
}
function basicURL(points,alternatives){
 return `https://router.project-osrm.org/route/v1/driving/${points.map(p=>p.join(',')).join(';')}?overview=full&geometries=geojson&steps=true&alternatives=${alternatives}`;
}
function markBasic(route){
 route.provider='OSRM';route.closureCheckedAt=null;route.trafficCheckedAt=null;
}
async function preferBayuCrossover(data,from,to,alternatives,signal,refresh){
 const primary=data.routes[0],loop=bayuLoopMetres(primary);
 if(loop===null||loop<110)return;
 const earlier=data.routes.findIndex(r=>{const distance=bayuLoopMetres(r);return distance!==null&&distance<75});
 if(earlier>0){data.routes.unshift(...data.routes.splice(earlier,1));return}
 const url=basicURL([from,bayuSouthbound,to],false)+'&continue_straight=true';
 try{
  const {r,d}=await getJSON(url,refresh?{cache:'reload'}:{},signal,6000);
  const route=d.routes?.[0];
  if(!r.ok||d.code!=='Ok'||!route||route.legs?.length!==2||root.LapanRoadRestrictions.blocked(route.geometry?.coordinates))return;
  const correctedLoop=bayuLoopMetres(route);
  const [approach,rest]=route.legs.map(leg=>leg.steps);
  if(correctedLoop===null||correctedLoop>=75||route.distance>primary.distance+1500||!approach?.length||!rest?.length)return;
  const turn=approach.find(step=>step.maneuver?.modifier==='uturn');
  const [lon,lat]=turn?.maneuver?.location||[];
  if(!(lon>=101.45070&&lon<=101.45083&&Math.abs(lat-2.9773533)<.0001))return;
  if(approach.at(-1).maneuver.type!=='arrive'||rest[0].maneuver.type!=='depart')return;
  // The intermediate point is a routing constraint, so omit its arrival and
  // join the departure geometry to the preceding instruction.
  const last=approach.at(-2),departure=rest[0];
  last.geometry.coordinates=[...last.geometry.coordinates,...departure.geometry.coordinates.slice(1)];
  last.distance+=departure.distance;
  last.duration+=departure.duration;
  turn.maneuver.type='turn';
  route.legs=[{steps:[...approach.slice(0,-1),...rest.slice(1)]}];
  markBasic(route);
  route.vehicle='car';
  data.routes=alternatives?[route,...data.routes.slice(0,2)]:[route];
 }catch(error){
  if(signal?.aborted)throw error;
  // The provider's original route is still usable if the local check fails.
 }
}
async function request(from,to,alternatives,signal,_allowBasic,purpose='planning',refresh=false,vehicle='car',avoidTolls=false){
 if(signal?.aborted)throw new DOMException('Routing cancelled','AbortError');
 let provider=root.document?.documentElement?.dataset?.routingProvider||'TomTom',revision=0,geometryMode='full',geometryRevision=0;
 if(root.document?.documentElement?.dataset?.routingConfig==='server'){
  try{const {r,d}=await getJSON('/api/routing-config',{cache:'no-store'},signal,4000);if(!r.ok||!['TomTom','OSRM','HERE','Valhalla'].includes(d.provider))throw Error();provider=d.provider;revision=d.revision||0;geometryMode=d.tomTomGeometry||'full';geometryRevision=d.tomTomGeometryRevision||0}
  catch(e){if(signal?.aborted)throw new DOMException('Routing cancelled','AbortError');provider='OSRM'}
 }
 if(!['car','motorcycle'].includes(vehicle))throw Error('Choose Car or Motorcycle.');
 if(avoidTolls&&provider==='OSRM')throw Error('Toll avoidance is unavailable with basic routing. Choose Faster or try again later.');
 if(vehicle==='motorcycle'&&provider==='OSRM')throw Error('Motorcycle routing requires TomTom or HERE. Ask the administrator to change the routing provider.');
 const key=JSON.stringify({from,to,alternatives,provider,revision,geometryMode,geometryRevision,vehicle,avoidTolls});
 if(purpose==='planning'&&!refresh&&lastPlan?.key===key&&Date.now()-lastPlan.at<120000)return copy(lastPlan.data);
 if(purpose==='planning'&&refresh)lastPlan=null;
 const remember=data=>{
  data.routes.forEach(correctUTurns);
  if(avoidTolls)data.routes.forEach(route=>route.avoidTolls=true);
  if(purpose==='planning'){
   const checked=Date.parse(data.checkedAt),at=['TomTom','HERE'].includes(data.source)?checked:Date.now();
   lastPlan=Number.isFinite(at)?{key,at,data:copy(data)}:null;
  }
  return data;
 };
 let error;
 const osrmOnly=provider==='OSRM';
 if(osrmOnly)error={allowBasic:true,retryAfterMs:0};
 if(!osrmOnly){
 try{
  const {r,d}=await getJSON('/api/route',{method:'POST',headers:{'Content-Type':'application/json',...(root.LapanJunctionPreview&&!/LapanMy[-/ ]|AndroidAuto/i.test(root.navigator?.userAgent||'')?{'X-Lapan-Junction-Preview':'1'}:{})},body:JSON.stringify({from,to,alternatives,purpose,vehicle,...(refresh?{refresh:true}:{}),...(avoidTolls?{avoidTolls:true}:{})})},signal,provider==='TomTom'?32000:avoidTolls?29000:19000);
  if(r.ok&&d.code==='Ok'&&d.routes?.length){
   d.routes.forEach(route=>route.vehicle=vehicle);
   if(d.source==='HERE'&&vehicle==='car'&&!avoidTolls)await preferBayuCrossover(d,from,to,alternatives,signal,refresh);
   return remember(d);
  }
  // Never bypass input errors, no-route decisions or rejected restricted routes.
  error=Object.assign(new Error(d.error||'Live routing unavailable'),{allowBasic:d.allowBasic===true||r.status===429||r.status>=500,retryAfterMs:Math.min(300000,Math.max(0,Number(d.retryAfterSeconds)||0))*1000});
 }catch(e){if(signal?.aborted)throw new DOMException('Routing cancelled','AbortError');error=Object.assign(new Error('Live routing connection unavailable.'),{allowBasic:true})}
 }
 if(avoidTolls){
  if(error.allowBasic)error.message='Toll avoidance is temporarily unavailable. Choose Faster or try again later.';
  error.allowBasic=false;throw error;
 }
 if(vehicle==='motorcycle')throw Object.assign(new Error((error.message||'Motorcycle routing is unavailable.')+' For motorcycles, car routing cannot be used as a fallback.'),{allowBasic:false});
 if(!error.allowBasic)throw error;
 if(signal?.aborted)throw new DOMException('Routing cancelled','AbortError');
 let result;
 try{result=await getJSON(basicURL([from,to],alternatives),refresh?{cache:'reload'}:{},signal,10000)}catch(e){if(signal?.aborted)throw new DOMException('Routing cancelled','AbortError');throw Object.assign(new Error('Live and basic routing are unavailable. Please retry.'),{retryAfterMs:error.retryAfterMs})}
 const {r,d}=result;
 if(!r.ok||d.code!=='Ok'||!d.routes?.length)throw Object.assign(new Error('Basic routing is also unavailable. Please retry.'),{retryAfterMs:error.retryAfterMs});
 d.routes=d.routes.filter(route=>Array.isArray(route.geometry?.coordinates)&&route.geometry.coordinates.length>=2&&!root.LapanRoadRestrictions.blocked(route.geometry.coordinates));
 if(!d.routes.length)throw Error('No basic route avoiding the reported restriction is available.');
 d.routes.forEach(markBasic);return remember(d);
}
const alignmentReasons={
 alternative:'alternative route','local-correction':'manual road correction','ineligible':'vehicle not supported','route-size':'route outside beta limits','shape-size':'too many geometry points','trace-size':'too many trace points','not-configured':'Valhalla not configured',busy:'Valhalla busy','rate-limited':'Valhalla rate limited',timeout:'Valhalla timed out',redirect:'Valhalla redirect','service-error':'Valhalla service error','trace-rejected':'Valhalla rejected trace','response-size':'response too large','invalid-trip':'invalid Valhalla trip',unverified:'ferry or toll check failed','length-difference':'route length differs','endpoint-offset':'route endpoints differ','path-divergence':'route path differs','local-restriction':'local road restriction','junction-budget':'junction check used alignment budget','protected-join':'corrected road join could not be validated',unavailable:'alignment unavailable'
};
function alignmentLabel(route){
 if(['matched','partial'].includes(route?.geometryAlignment)){
  if(root.LapanDrive?.displayGeometry&&root.LapanDrive.displayGeometry(route)===route.geometry)return 'TomTom full-precision map (not matched: invalid display geometry)';
  if(route.geometryAlignment==='partial'){const coverage=Number.isFinite(route.alignmentCoverage)?' · '+route.alignmentCoverage+'%':'';return 'Valhalla-aligned sections (Beta'+coverage+' · '+(route.generalJunction?'verified road correction':'manual road correction')+' protected)'+(route.alignmentStartMatched===false?' · start not matched: '+(alignmentReasons[route.alignmentStartReason]||'alignment unavailable'):'');}
  return 'Valhalla-aligned map (Beta)';
 }
 if(route?.geometryAlignment==='fallback')return 'TomTom full-precision map (not matched: '+(alignmentReasons[route.alignmentReason]||'alignment unavailable')+')';
 return '';
}
function junctionLabel(route,details=false){
 if(route?.generalJunction)return details?' · Verified slip-road correction (Beta; estimated ETA; slip-road traffic/closures not verified)':' · Verified slip-road correction (Beta)';
 if(route?.junctionCheck&&route.junctionCheck!=='applied')return ' · Junction checked; original turn retained';
 return '';
}
function stagingAlignment(route){
 const banner=root.document?.querySelector?.('.staging-build');
 if(!banner)return;
 const original=banner.dataset?.originalStatus||banner.textContent;
 if(banner.dataset&&!banner.dataset.originalStatus)banner.dataset.originalStatus=original;
 const alignment=alignmentLabel(route);
 const version=original.match(/STAGING · v[\d.]+/)?.[0]||'STAGING';
 banner.textContent=alignment?version+' · '+(alignment.startsWith('Valhalla')?'TomTom · ':'')+alignment+(route?.kebunSlip?' · Jalan Kebun slip road adjusted':'')+junctionLabel(route):original;
}
// Render only actionable route limitations, never provider geometry diagnostics.
function routeSafetyNote(route){
 if(!route)return '';
 if(route.vehicle==='truck')return 'Route preview only. Check posted restrictions.';
 if(['OSRM','Valhalla'].includes(route.provider))return route.vehicle==='motorcycle'?'Road closures not checked. Motorcycle restrictions may be incomplete.':'Road closures not checked.';
 if(route.kebunSlip||route.generalJunction)return 'Slip-road traffic and closures not verified.';
 if(route.vehicle==='motorcycle')return 'Motorcycle restrictions may be incomplete. Obey road signs.';
 return '';
}
function appendSafetyNote(card,route){
 const warning=routeSafetyNote(route);
 if(!warning||!card?.ownerDocument)return;
 const note=card.ownerDocument.createElement('small');
 note.className='route-safety-note';
 note.textContent=warning;
 card.append(note);
}
function label(route){const provider=route?.provider;const description=alignmentLabel(route),alignment=(description?' · '+description:'')+(route?.kebunSlip?' · Jalan Kebun slip road adjusted (estimated ETA; slip-road traffic/closures not verified)':'')+junctionLabel(route,true);if(provider==='Valhalla')return 'Valhalla '+(route.vehicle==='motorcycle'?'motorcycle ':'')+'route · OpenStreetMap · no live traffic or closure checks';if(route?.vehicle==='motorcycle')return provider+' motorcycle route · '+(provider==='TomTom'?'beta · ':'')+'restrictions and dedicated lanes may be incomplete · obey road signs'+alignment;if(route?.bayuCrossover)return 'TomTom route · Bayu Impian U-turn adjusted · estimated ETA'+alignment;if(['TomTom','HERE'].includes(provider))return provider+' live route · closures checked at '+new Date(route.closureCheckedAt).toLocaleTimeString('en-MY',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'})+' · reported closures only'+alignment;return 'OSRM basic route · no live traffic · road closures NOT checked'}
root.LapanRouting={request,label,stagingAlignment,alignmentLabel,routeSafetyNote,appendSafetyNote};if(typeof module==='object')module.exports={request,label,alignmentLabel,routeSafetyNote,appendSafetyNote};
})(typeof window==='object'?window:globalThis);
