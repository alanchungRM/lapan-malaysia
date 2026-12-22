(function(root){
 'use strict';
 const CHECKPOINT='lapan-web-journey-v1',AGE=12*60*60*1000;
 const place=p=>Array.isArray(p)&&p.length===3&&typeof p[0]==='string'&&p[0].length>0&&p[0].length<=250&&Number.isFinite(p[1])&&Number.isFinite(p[2])&&p[1]>=.8&&p[1]<=7.6&&p[2]>=99&&p[2]<=120;
 function checkpoint(j,now=Date.now()){
  if(!j||!place(j.destination)||!['car','motorcycle'].includes(j.vehicle)||typeof j.avoidTolls!=='boolean'||typeof j.id!=='string'||!j.id||j.rvStop&&!place(j.rvStop))return null;
  return {id:j.id,savedAt:now,destination:j.destination.slice(),vehicle:j.vehicle,avoidTolls:j.avoidTolls,rvStop:j.rvStop?j.rvStop.slice():null};
 }
 function read(storage,now=Date.now()){
  try{const raw=storage.getItem(CHECKPOINT);if(!raw)return null;const j=JSON.parse(raw);
   if(!Number.isFinite(j?.savedAt)||j.savedAt>now||now-j.savedAt>AGE||!checkpoint(j,j.savedAt)){storage.removeItem(CHECKPOINT);return null}
   return checkpoint(j,j.savedAt);
  }catch{ return null }
 }
 function write(storage,j,now=Date.now()){try{const valid=checkpoint(j,now);if(!valid)return false;storage.setItem(CHECKPOINT,JSON.stringify(valid));return true}catch{return false}}
 function clear(storage,id){try{if(!id||read(storage)?.id===id)storage.removeItem(CHECKPOINT)}catch{}}
 function validRoute(r){return r&&Number.isFinite(r.duration)&&r.duration>0&&Number.isFinite(r.distance)&&r.distance>0&&
  Array.isArray(r.geometry?.coordinates)&&r.geometry.coordinates.length>=2&&r.geometry.coordinates.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=99&&p[0]<=120&&p[1]>=.8&&p[1]<=7.6)&&
  Array.isArray(r.legs)&&r.legs.length>0&&r.legs.every(l=>Array.isArray(l.steps)&&l.steps.length&&l.steps.every(s=>Array.isArray(s.maneuver?.location)&&s.maneuver.location.every(Number.isFinite)))}
 function options(routes,allow=()=>true){const seen=new Set();return (Array.isArray(routes)?routes:[]).filter(r=>{
  if(!validRoute(r)||!allow(r))return false;const key=JSON.stringify(r.geometry.coordinates);if(seen.has(key))return false;seen.add(key);return true;
 }).slice(0,3)}
 const api={CHECKPOINT,AGE,checkpoint,read,write,clear,options,validRoute};
 if(typeof module==='object'&&module.exports){module.exports=api;return}
 if(!root.document)return;
 const node=id=>document.getElementById(id),memory=root.LapanRouteMemory;
 // Browser-local storage only. If disabled, navigation still works.
 const storage={getItem:k=>root.localStorage.getItem(k),setItem:(k,v)=>root.localStorage.setItem(k,v),removeItem:k=>root.localStorage.removeItem(k)};
 const message=(el,text)=>{el.textContent=root.LapanI18n?.t?.(text)||text};
 const resumeDialog=node('resumeJourneyDialog'),routesDialog=node('chooseRouteDialog'),forgetDialog=node('forgetRoutesDialog');
 const planConsent=node('rememberRoute'),activeConsent=node('learnDuringNavigation');
 const id=()=>root.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
 let active=null,training=null,requested=false,checkpointAt=0,resumeCandidate=null,recallBusy=false;
 let alternativeRequest=null,readyOptions=null;
 const routePrefs=route=>({vehicle:route?.vehicle==='motorcycle'?'motorcycle':'car',avoidTolls:route?.avoidTolls===true});
 const current=()=>routes[selected];
 const journey=()=>({destination:chosen.destination,...routePrefs(current()),rvStop});
 const eligible=()=>!!memory&&!rvStop&&!!current()&&current().vehicle!=='truck';
 function renderLearning(){
  node('routeMemoryControl').hidden=!eligible()||document.body.classList.contains('guiding');
  node('learningControl').hidden=!eligible();
  activeConsent.checked=requested;
  node('navRoutes').disabled=!navResume||navBackground||navTitle.textContent==='You have arrived';
 }
 function forgetTraining(){requested=false;training=null;activeConsent.checked=false;planConsent.checked=false}
 function setLearning(on){
  requested=!!on&&eligible();training=requested?memory.begin(journey()):null;activeConsent.checked=requested;
  if(requested&&lastGPS)memory.sample(training,lastGPS.p);
 }
 function cancelAlternatives(){
  alternativeRequest?.abort();alternativeRequest=null;readyOptions=null;
  node('refreshAlternatives').disabled=false;
  if(routesDialog.open)routesDialog.close();
 }
 function clearActive(){if(active)clear(storage,active.id);active=null;checkpointAt=0}
 function makeCheckpoint(){
  if(!chosen.destination||current()?.vehicle==='truck')return;
  active={id:id(),...journey()};checkpointAt=Date.now();write(storage,active,checkpointAt);
 }
 function begin(consent){node('routeMemoryResult').hidden=true;clearActive();makeCheckpoint();setLearning(consent);renderLearning()}
 function sample(p){
  if(active&&Date.now()-checkpointAt>=300000){checkpointAt=Date.now();write(storage,active,checkpointAt)}
  if(requested)memory.sample(training,p);
  renderLearning()
 }
 function arrive(){
  const result=node('routeMemoryResult');const save=requested&&memory.finish(training,storage);
  if(requested){message(result,save?'Route remembered on this device.':'Route not saved: insufficient GPS data.');result.hidden=false}
  forgetTraining();clearActive();cancelAlternatives();renderLearning();
 }
 function end(){clearActive();forgetTraining();cancelAlternatives();node('routeMemoryResult').hidden=true;renderLearning()}
 function match(origin,destination,choices,vehicle,avoidTolls,stop){
  if(stop||vehicle==='truck'||!memory||!place(origin)||!place(destination))return -1;
  return memory.match(storage,origin.slice(1),{destination,vehicle,avoidTolls},choices);
 }
 const freshPosition=()=>new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(Error('GPS unavailable'));
  navigator.geolocation.getCurrentPosition(p=>{
   const c=p.coords,t=p.timestamp;
   if(!Number.isFinite(t)||Date.now()-t>15000||t>Date.now()+1000||!Number.isFinite(c.accuracy)||c.accuracy>100||!place(['My location',c.latitude,c.longitude]))return reject(Error('GPS unavailable'));
   resolve([c.latitude,c.longitude]);
  },reject,{enableHighAccuracy:true,timeout:12000,maximumAge:0})
 });
 function latestPosition(){
  const p=lastGPS?.p,c=p?.coords;
  return p&&Date.now()-p.timestamp<=15000&&Number.isFinite(c?.accuracy)&&c.accuracy<=50&&place(['My location',c.latitude,c.longitude])?[c.latitude,c.longitude]:null;
 }
 function sameDestination(a,b){return a&&b&&a[1]===b[1]&&a[2]===b[2]}
 function currentRequest(q){return navSession===q.session&&current()===q.route&&navResume&&!navBackground&&!rerouteBusy&&!rerouteRetry&&document.visibilityState!=='hidden'&&sameDestination(activeDestination(),q.destination)&&routesDialog.open}
 function showRouteStatus(text){message(node('freshRoutesStatus'),text)}
 async function findAlternatives(){
  if(!routesDialog.open)return;
  alternativeRequest?.abort();readyOptions=null;node('freshRoutes').replaceChildren();
  if(!navResume||navBackground||rerouteBusy||rerouteRetry){showRouteStatus('Wait for the current route update, then refresh routes.');return}
  const pos=latestPosition(),dest=activeDestination(),route=current();
  if(!pos||!dest||!route){showRouteStatus('Waiting for accurate GPS. Refresh routes when location is available.');return}
  const q={session:navSession,route,destination:dest.slice(),pos,at:Date.now()},ctrl=new AbortController();
  alternativeRequest=ctrl;clearTrafficOffer();showRouteStatus('Finding current route options…');node('refreshAlternatives').disabled=true;
  const timer=setTimeout(()=>ctrl.abort(),40000);
  try{
   const prefs=routePrefs(route);
   const result=await root.LapanRouting.request([pos[1],pos[0]],[dest[2],dest[1]],true,ctrl.signal,false,'planning',true,prefs.vehicle,prefs.avoidTolls);
   if(alternativeRequest!==ctrl||ctrl.signal.aborted||!currentRequest(q))return;
   const choices=options(result.routes,r=>!root.LapanRoadRestrictions?.blocked(r.geometry.coordinates)&&(!r.vehicle||r.vehicle===prefs.vehicle)&&(!prefs.avoidTolls||r.avoidTolls===true));
   readyOptions={...q,choices,at:Date.now()};
   showRouteStatus(choices.length>1?'Select an alternative route.':choices.length?'Only one fresh route is available.':'No fresh route is available. Keep your current route or retry.');
   const matchIndex=match(['My location',...pos],dest,choices,prefs.vehicle,prefs.avoidTolls,rvStop);
   choices.forEach((r,i)=>{
    const b=document.createElement('button');b.type='button';b.className='fresh-route-choice';
    const title=document.createElement('strong');message(title,i===matchIndex?'Remembered route':i===0?'Suggested route':'Alternative route');
    const detail=document.createElement('span');detail.textContent=duration(r.duration)+' · '+(r.distance/1000).toFixed(1)+' km';
    b.append(title,detail);const warning=root.LapanRouting.routeSafetyNote?.(r);if(warning){const small=document.createElement('small');message(small,warning);b.append(small)}
    b.onclick=()=>accept(i);node('freshRoutes').append(b)
   });
  }catch{if(alternativeRequest===ctrl&&currentRequest(q))showRouteStatus('No fresh route is available. Keep your current route or retry.')}
  finally{clearTimeout(timer);if(alternativeRequest===ctrl){alternativeRequest=null;node('refreshAlternatives').disabled=false;if(ctrl.signal.aborted&&currentRequest(q))showRouteStatus('Route request timed out. Refresh routes to try again.')}}
 }
 function accept(i){
  const q=readyOptions,r=q?.choices[i],pos=latestPosition();
  if(!q||!r||!pos||!currentRequest(q)||Date.now()-q.at>30000||map.distance(pos,q.pos)>150||nearestRoad(pos,[{geometry:r.geometry}]).distance>50){
   showRouteStatus('Your location or route has changed. Refresh routes to choose again.');node('freshRoutes').replaceChildren();readyOptions=null;return
  }
  cancelAlternatives();root.LapanVoice?.cancel();applyNavigationRoute(pos,[r]);rerouteLast=Date.now();
 }
 node('navRoutes').onclick=()=>{if(!navResume||navBackground)return;renderLearning();routesDialog.showModal();void findAlternatives()};
 node('refreshAlternatives').onclick=()=>void findAlternatives();
 node('keepCurrentRoute').onclick=cancelAlternatives;
 node('closeRouteChooser').onclick=cancelAlternatives;
 routesDialog.addEventListener('cancel',e=>{e.preventDefault();cancelAlternatives()});
 routesDialog.addEventListener('close',()=>{
  if(routesDialog.open)return;
  alternativeRequest?.abort();alternativeRequest=null;readyOptions=null;node('refreshAlternatives').disabled=false
 });
 activeConsent.onchange=()=>setLearning(activeConsent.checked);
 node('forgetRememberedRoutes').onclick=()=>forgetDialog.showModal();
 node('cancelForgetRoutes').onclick=()=>forgetDialog.close();
 node('confirmForgetRoutes').onclick=()=>{forgetTraining();memory?.clear(storage);for(const badge of node('routes').querySelectorAll('.badge'))if(badge.textContent==='Remembered route'||badge.textContent===root.LapanI18n?.t?.('Remembered route'))badge.textContent=root.LapanI18n?.t?.('Saved preference cleared.')||'Saved preference cleared.';forgetDialog.close();renderLearning();status(root.LapanI18n?.t?.('Remembered routes cleared.')||'Remembered routes cleared.')};
 function dismissResume(){if(recallBusy)return;if(resumeCandidate)clear(storage,resumeCandidate.id);resumeCandidate=null;if(resumeDialog.open)resumeDialog.close()}
 node('discardJourney').onclick=dismissResume;
 resumeDialog.addEventListener('cancel',e=>{e.preventDefault();dismissResume()});
 node('resumeJourney').onclick=async()=>{
  const saved=resumeCandidate;if(!saved||recallBusy)return;
  recallBusy=true;node('resumeJourney').disabled=true;node('discardJourney').disabled=true;
  message(node('resumeJourneyStatus'),'Finding your location…');
  try{
   const origin=await freshPosition();if(resumeCandidate!==saved)return;
   placeSearch.cancel();invalidatePlan();node('vehicle').value=saved.vehicle;node('avoidTolls').checked=saved.avoidTolls;document.querySelector('input[name="routePreference"][value="faster"]').checked=!saved.avoidTolls;updateVehicleControls();
   chosen.origin=['My location',...origin];chosen.destination=saved.destination.slice();chosen.savedKind=null;rvStop=saved.rvStop?.slice()||null;
   node('origin').value=chosen.origin[0];node('destination').value=chosen.destination[0];
   message(node('resumeJourneyStatus'),'Finding current route options…');
   const ok=await node('plan').onclick(true,()=>resumeCandidate===saved);
   if(!ok){message(node('resumeJourneyStatus'),'Could not calculate a new route. Check GPS or connection and retry.');return}
   resumeCandidate=null;active=saved;checkpointAt=saved.savedAt;resumeDialog.close();
   await node('start').onclick();
   // If voice or GPS preparation cannot start, retain the previous checkpoint
   // and let the user retry manually with the newly planned route.
   if(!active)write(storage,saved,saved.savedAt);
  }catch{message(node('resumeJourneyStatus'),'Could not calculate a new route. Check GPS or connection and retry.')}
  finally{recallBusy=false;node('resumeJourney').disabled=false;node('discardJourney').disabled=false}
 };
 root.LapanWebJourney={begin,end,arrive,sample,match,cancelAlternatives,choosing:()=>routesDialog.open,clearPlanConsent(){planConsent.checked=false},takeConsent(){return planConsent.checked}};
 new MutationObserver(renderLearning).observe(document.body,{attributes:true,attributeFilter:['class']});
 new MutationObserver(renderLearning).observe(node('routes'),{childList:true});
 renderLearning();
 // Only prompt after an actual interruption, and never silently navigate.
 function offerResume(){
  if(document.visibilityState==='hidden'||document.body.classList.contains('guiding')||resumeDialog.open||root.lapanMobileVersion)return;
  const saved=read(storage);if(!saved)return;resumeCandidate=saved;
  node('resumeJourneyDestination').textContent=(saved.rvStop||saved.destination)[0];message(node('resumeJourneyStatus'),'');resumeDialog.showModal()
 }
 // Delay until other existing page-start setup is complete.
 root.addEventListener('load',offerResume,{once:true});
})(typeof window==='object'?window:globalThis);
