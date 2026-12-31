const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('web/app.js','utf8');
const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
function harness(){
 let clock=100000,serial=0,acq,watcher,clears=0,requests=[],stopped=0,applied=0;
 const timeouts=new Map(),intervals=new Map(),nodes=new Map(),statuses=[];
 const $=id=>{if(!nodes.has(id))nodes.set(id,{disabled:false,hidden:false,textContent:'',value:'off',classList:{add(){},remove(){}}});return nodes.get(id)};
 const navTitle={textContent:''};
 const route={duration:100,distance:1000,legs:[{steps:[{geometry:{coordinates:[[101,3],[101.1,3]]},maneuver:{location:[101,3]}},{geometry:{coordinates:[[101.1,3],[101.2,3]]},maneuver:{location:[101.1,3]}},{maneuver:{location:[101.2,3]}}]}],geometry:{coordinates:[[101,3],[101.2,3]]}};
 const coords=(lat=3,lon=101.05,accuracy=10)=>({timestamp:clock,coords:{latitude:lat,longitude:lon,accuracy}});
 const ctx={$,navTitle,Date:{now:()=>clock},Math,Number,AbortController,console,
  navigator:{userAgent:'Test Browser',geolocation:{getCurrentPosition(ok,error){acq={ok,error}},watchPosition(ok,error){watcher={ok,error};return 1},clearWatch(){clears++}}},
  window:{isSecureContext:true,LapanRouting:{request(a,b,c,signal){return new Promise((resolve,reject)=>requests.push({a,b,signal,resolve,reject}))}},LapanWebJourney:{takeConsent(){},begin(){},sample(){},end(){stopped++},cancelAlternatives(){} }},
  document:{visibilityState:'visible'},routes:[route],chosen:{destination:['Test',3,101.2]},selected:0,watch:null,spoken:-1,userMarker:null,
  map:{removeLayer(){},distance(){return 500}},
  L:{circleMarker(pos){return {pos,setLatLng(p){this.pos=p},getLatLng(){return {lat:this.pos[0],lng:this.pos[1]}},addTo(){return this}}}},
  activeDestination:()=>['Test',3,101.2],status(){},showTurnArrow(){},clearTrafficOffer(){},drawRemaining(){},followLeaflet(){},checkTrafficOffer(){},instruction:()=> 'Turn left',
  showNav(title,message){statuses.push(title);navTitle.textContent=title},
  setNavText(node,text){node.textContent=text},cleanupNavigation(fn){try{fn()}catch{}},
  applyNavigationRoute(pos,routes){applied++;ctx.routes=routes;navTitle.textContent='Route updated'},
  setTimeout(fn,ms){const id=++serial;timeouts.set(id,{fn,ms});return id},clearTimeout:id=>timeouts.delete(id),
  setInterval(fn,ms){const id=++serial;intervals.set(id,{fn,ms});return id},clearInterval:id=>intervals.delete(id)
 };
 vm.createContext(ctx);
 vm.runInContext(section('let rerouteLast=','const navTitle=')+section('function releaseGPS(){','function renderNextTurnPreview(')+section('function failNavigation(','// Distance from the GPS')+section('function nearestRoad(','$(\'start\').onclick=')+section('function startGuidance(){','// A hidden browser')+section('function navigationVisibility(){','document.addEventListener?.(\'visibilitychange\'')+section('async function rerouteFrom(pos){',"$('basicRoute').onclick=")+`
 function endGuidance(){navSession++;releaseGPS();pauseRoutingRequests();navResume=null;navBackground=false;lastGPS=null;lastFix=0;gpsRecovering=false;rerouteLast=0;rerouteFailures=0;rerouteMisses=0;offRouteSince=0;window.LapanWebJourney.end()}
 function finishArrival(){navSession++;releaseGPS();pauseRoutingRequests();navResume=null}
 `,ctx);
 const run=code=>vm.runInContext(code,ctx),tick=ms=>{clock+=ms};
 const fire=ms=>{const entry=[...timeouts].find(([,t])=>t.ms===ms);assert.ok(entry,'expected timer '+ms);timeouts.delete(entry[0]);entry[1].fn()};
 return {run,ctx,$,coords,tick,fire,statuses,requests,intervals,timeouts,get acq(){return acq},get watcher(){return watcher},get clears(){return clears},get stopped(){return stopped},get applied(){return applied},title:()=>navTitle.textContent};
}
(async()=>{
 let h=harness();h.run('startGuidance()');h.acq.ok(h.coords(3.02));assert.equal(h.requests.length,1,'first off-route fix starts reroute');const old=h.watcher,firstRequest=h.requests[0],session=h.run('navSession'),stops=h.stopped;
 h.tick(12000);h.watcher.error({code:3});assert.equal(h.title(),'Reconnecting GPS…');assert.ok(firstRequest.signal.aborted,'old route request cancelled');assert.equal(h.run('navSession'),session);assert.equal(h.stopped,stops,'journey not ended');assert.equal(h.$('start').disabled,true);
 old.ok(h.coords(3.04));assert.equal(h.requests.length,1,'retired watcher cannot reroute');firstRequest.resolve({routes:[]});await new Promise(setImmediate);assert.equal(h.applied,0,'late route ignored');
 h.tick(2000);h.fire(2000);h.acq.error({code:2});assert.equal(h.title(),'Reconnecting GPS…');h.tick(4000);h.fire(4000);h.acq.ok(h.coords(3.02));assert.equal(h.requests.length,2,'reroute automatically from new fix');assert.equal(h.run('gpsRecovering'),false);
 // No signal for >20s despite a watch: retain the journey, automatically reacquire.
 h=harness();h.run('startGuidance()');h.acq.ok(h.coords());h.tick(21000);[...h.intervals.values()][0].fn();assert.equal(h.title(),'Reconnecting GPS…');h.tick(2000);h.fire(2000);h.acq.ok(h.coords());assert.equal(h.title(),'GPS guidance active');assert.equal(h.run('gpsRecovering'),false);
 // Initial timeout and permission denial are distinct.
 h=harness();h.run('startGuidance()');h.fire(18000);assert.equal(h.title(),'Reconnecting GPS…');h.fire(2000);h.acq.error({code:1});assert.equal(h.title(),'Allow location access');assert.equal(h.run('navResume'),null);assert.equal(h.$('start').disabled,false);
 // Stopping or backgrounding cancels recovery and prevents stale callbacks.
 h=harness();h.run('startGuidance()');h.acq.error({code:2});let callback=[...h.timeouts.values()].find(t=>t.ms===2000).fn;h.run('endGuidance()');callback();assert.equal(h.run('navResume'),null);
 h=harness();h.run('startGuidance()');h.acq.ok(h.coords());h.tick(13000);h.watcher.error({code:3});callback=[...h.timeouts.values()].find(t=>t.ms===2000).fn;h.ctx.document.visibilityState='hidden';h.run('navigationVisibility()');callback();h.ctx.document.visibilityState='visible';h.run('navigationVisibility()');h.acq.ok(h.coords());assert.equal(h.title(),'GPS guidance active');
 // Weak fix does not move the marker or submit a route; subsequent valid fix recovers.
 h=harness();h.run('startGuidance()');h.acq.ok(h.coords());const marker=h.ctx.userMarker.getLatLng();h.tick(1000);h.watcher.ok(h.coords(3.02,101.05,250));assert.equal(h.title(),'GPS signal is weak');assert.deepEqual(h.ctx.userMarker.getLatLng(),marker);assert.equal(h.requests.length,0);h.tick(1000);h.watcher.ok(h.coords());assert.equal(h.title(),'GPS guidance active');
 console.log('PASS: transient GPS timeout during reroute, cancelled stale request, automatic fresh-fix reroute, silent watch recovery, bounded retry, permission denial, stop/background cancellation and weak-fix safety');
})().catch(e=>{console.error(e);process.exitCode=1});
