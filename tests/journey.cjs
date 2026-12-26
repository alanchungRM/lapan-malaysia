const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const j=require('../web/journey.js'),m=require('../web/route-memory.js');
const data=new Map(), storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
let now=Date.now();
const dest=['Destination',3.166,101.706],origin=[3.15,101.69],trip={id:'active',destination:dest,vehicle:'car',avoidTolls:false};
assert.equal(j.write(storage,{...trip,origin,geometry:[origin],rawGPS:origin},now),true);
assert.deepEqual(Object.keys(JSON.parse(storage.getItem(j.CHECKPOINT))).sort(),['avoidTolls','destination','id','rvStop','savedAt','vehicle']);
assert.deepEqual(j.read(storage,now).destination,dest);
j.clear(storage,'unrelated');assert.ok(j.read(storage,now));
assert.equal(j.read(storage,now+j.AGE+1),null);
assert.equal(j.write(storage,{...trip,vehicle:'truck'},now),false);
assert.equal(j.write(storage,{...trip,rvStop:['RV stop',3.155,101.695]},now),true);
assert.equal(j.read(storage,now).rvStop[0],'RV stop');
j.clear(storage,'active');assert.equal(j.read(storage,now),null);
const points=[];for(let i=0;i<=8;i++)points.push([3.15+i*.002,101.69]);for(let i=1;i<=8;i++)points.push([3.166,101.69+i*.002]);
const route={provider:'TomTom',closureCheckedAt:new Date(now).toISOString(),duration:600,distance:3300,vehicle:'car',geometry:{coordinates:points.map(([y,x])=>[x,y])},legs:[{steps:[{maneuver:{location:[101.69,3.15]}},{maneuver:{location:[101.706,3.166]}}]}]};
assert.equal(j.options([route,JSON.parse(JSON.stringify(route)),{}, {...route,duration:NaN}]).length,1);
assert.equal(j.options([route],()=>false).length,0);
assert.equal(m.read(storage,now).length,0);
assert.equal(m.finish(null,storage,now),false);
const incomplete=m.begin(trip);m.sample(incomplete,{timestamp:now,coords:{latitude:origin[0],longitude:origin[1],accuracy:8}},now);assert.equal(m.finish(incomplete,storage,now),false);
assert.equal(m.read(storage,now).length,0);
const run=m.begin(trip);
for(const [latitude,longitude] of points){now+=20000;m.sample(run,{timestamp:now,coords:{latitude,longitude,accuracy:8}},now)}
assert.equal(m.finish(run,storage,now),true);
route.closureCheckedAt=new Date(now).toISOString();
const detour={...route,geometry:{coordinates:[[101.69,3.15],[101.706,3.15],[101.706,3.166]]}};
assert.equal(m.match(storage,origin,trip,[detour,route],now),1);
assert.equal(m.match(storage,origin,{...trip,avoidTolls:true},[route],now),-1);
assert.equal(m.match(storage,origin,trip,[{...route,provider:'Valhalla'}],now),-1);
assert.equal(m.match(storage,origin,trip,[{...route,closureCheckedAt:new Date(now-180000).toISOString()}],now),-1);
assert.equal(m.read(storage,now+m.AGE+1).length,0);
assert.equal(m.finish(run,storage,now),true);assert.equal(m.clear(storage),true);assert.equal(m.read(storage,now).length,0);
const app=fs.readFileSync('web/app.js','utf8'),source=fs.readFileSync('web/journey.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),css=fs.readFileSync('web/drive-ui.css','utf8'),layout=fs.readFileSync('web/nav-layout.js','utf8');
assert.match(app,/function startGuidance\(\)\{const rememberConsent=window.LapanWebJourney\?\.takeConsent\(\);endGuidance\(\)/);
assert.match(app,/LapanWebJourney\?\.begin\(rememberConsent\)/);
assert.match(app,/lastGPS=\{p,time:fixTime\};window.LapanWebJourney\?\.sample\(p\)/);
assert.match(app,/function finishArrival\(dest\)\{\s*window.LapanWebJourney\?\.arrive\(\)/);
assert.match(app,/function endGuidance\(\)\{window.LapanWebJourney\?\.end\(\)/);
assert.match(source,/LapanRouting.request\(\[pos\[1\],pos\[0\]\],\[dest\[2\],dest\[1\]\],true,ctrl.signal,false,'planning',true/);
assert.match(source,/map.distance\(pos,q.pos\)>150\|\|nearestRoad/);
assert.match(source,/node\('plan'\).onclick\(true/);
assert.match(html,/id="rememberRoute" type="checkbox" autocomplete="off"/);
assert.match(html,/id="resumeJourneyDialog"/);
assert.match(html,/id="navRoutes"/);
assert.match(html,/id="closeRouteChooser" type="button" aria-label="Close"/);
assert.match(css,/max-height:var\(--nav-card-max/);
assert.match(layout,/f.top-\(Number.isFinite\(t.top\)/);
assert.match(css,/#navWarnings:has\(#hazardWarning:not\(\.hidden\):not\(\[hidden\]\):not\(\[data-warning-dismissed\]\)\)/);
console.log('PASS: destination-only checkpoint, expiry and explicit cancel; completed opt-in GPS memory, fresh live-provider gate, future route matching, delete, distinct alternatives, integration and adaptive warning lane');

// Run the real browser controller against a minimal DOM/GPS/provider harness.
(async()=>{
 let clock=Date.now(),applied=null,request=null,planned=false,started=false,load;
 class Clock extends Date{static now(){return clock}}
 class El{
  constructor(){this.hidden=false;this.checked=false;this.disabled=false;this.open=false;this.children=[];this.events={};this.textContent='';this.value=''}
  addEventListener(name,cb){this.events[name]=cb}
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  querySelectorAll(){return []}
  showModal(){this.open=true}
  close(){this.open=false;this.events.close?.()}
 }
 const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id)};
 const webData=new Map(),webStorage={getItem:k=>webData.get(k)||null,setItem:(k,v)=>webData.set(k,v),removeItem:k=>webData.delete(k)};
 const fix=(latitude,longitude)=>({timestamp:clock,coords:{latitude,longitude,accuracy:7}});
 const ctx={Date:Clock,Math,JSON,Number,Array,Map,Set,Infinity,AbortController,setTimeout,clearTimeout,
  document:{visibilityState:'visible',body:{classList:{contains:()=>false}},getElementById:el,createElement:()=>new El(),querySelector:()=>el('faster')},
  localStorage:webStorage,MutationObserver:class{observe(){}},addEventListener:(event,cb)=>{if(event==='load')load=cb},
  routes:[{...route,closureCheckedAt:new Date(clock).toISOString()}],selected:0,chosen:{origin:['My location',...origin],destination:dest},rvStop:null,
  navResume:()=>{},navBackground:false,navSession:2,navTitle:{textContent:'GPS guidance active'},rerouteBusy:false,rerouteRetry:null,rerouteLast:0,
  lastGPS:{p:fix(...origin),time:clock},activeDestination:()=>ctx.chosen.destination,
  LapanRouting:{request:async(...args)=>{request=args;return {routes:[ctx.routes[0],ctx.routes[0]]}},routeSafetyNote:()=>''},LapanRoadRestrictions:{blocked:()=>false},
  LapanVoice:{cancel(){}},map:{distance:()=>0},nearestRoad:()=>({distance:0}),duration:s=>Math.round(s/60)+' min',
  clearTrafficOffer(){},applyNavigationRoute(pos,choices){applied=choices},status(){},placeSearch:{cancel(){}},invalidatePlan(){},updateVehicleControls(){},
  navigator:{geolocation:{getCurrentPosition(ok){ok(fix(...origin))}}}
 };
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/route-memory.js','utf8'),ctx);vm.runInContext(source,ctx);
 const controller=ctx.LapanWebJourney;
 controller.begin(false);assert.ok(j.read(webStorage,clock));assert.equal(el('learnDuringNavigation').checked,false);
 controller.sample(fix(...origin));controller.arrive();assert.equal(j.read(webStorage,clock),null);assert.equal(m.read(webStorage,clock).length,0);
 controller.begin(true);
 for(const [lat,lon] of points){clock+=20000;controller.sample(fix(lat,lon))}
 controller.arrive();assert.equal(m.read(webStorage,clock).length,1);assert.equal(el('routeMemoryResult').hidden,false);
 controller.begin(false);ctx.lastGPS={p:fix(...origin),time:clock};el('navRoutes').onclick();await new Promise(setImmediate);
 assert.equal(request[2],true);assert.equal(request[5],'planning');assert.equal(request[6],true);assert.equal(el('freshRoutes').children.length,1);
 // Dismiss a populated chooser without changing the route or ending guidance.
 const before=ctx.routes[ctx.selected],savedBefore=webStorage.getItem(j.CHECKPOINT);
 el('closeRouteChooser').onclick();assert.equal(el('chooseRouteDialog').open,false);assert.equal(applied,null);
 assert.equal(ctx.routes[ctx.selected],before);assert.equal(webStorage.getItem(j.CHECKPOINT),savedBefore);
 // Dismiss while a route request is pending. A stale result must not repaint or switch routes.
 const requestBefore=ctx.LapanRouting.request;
 let complete;ctx.LapanRouting.request=(...args)=>{request=args;return new Promise(resolve=>{complete=resolve})};
 el('navRoutes').onclick();assert.equal(el('refreshAlternatives').disabled,true);
 el('closeRouteChooser').onclick();assert.equal(request[3].aborted,true);assert.equal(el('refreshAlternatives').disabled,false);
 complete({routes:[before]});await new Promise(setImmediate);
 assert.equal(el('chooseRouteDialog').open,false);assert.equal(el('freshRoutes').children.length,0);assert.equal(applied,null);
 ctx.LapanRouting.request=requestBefore;
 // Escape/OS dialog cancel also keeps the active journey.
 el('navRoutes').onclick();await new Promise(setImmediate);let prevented=false;
 el('chooseRouteDialog').events.cancel({preventDefault(){prevented=true}});
 assert.ok(prevented);assert.equal(el('chooseRouteDialog').open,false);assert.equal(applied,null);
 // The familiar keep-current action and a fresh selection still work.
 el('navRoutes').onclick();await new Promise(setImmediate);el('keepCurrentRoute').onclick();assert.equal(el('chooseRouteDialog').open,false);
 el('navRoutes').onclick();await new Promise(setImmediate);
 el('freshRoutes').children[0].onclick();assert.equal(applied.length,1);
 // Reload-style recovery: a valid checkpoint remains after interruption, must
 // display confirmation, calculate a fresh route and only then begin guidance.
 controller.end();j.write(webStorage,trip,clock);load();assert.equal(el('resumeJourneyDialog').open,true);
 el('plan').onclick=async(force,stillCurrent)=>{assert.ok(force&&stillCurrent());planned=true;return true};
 el('start').onclick=()=>{started=true;controller.begin(false)};
 await el('resumeJourney').onclick();assert.ok(planned&&started);assert.equal(el('resumeJourneyDialog').open,false);
 assert.ok(j.read(webStorage,clock));controller.end();assert.equal(j.read(webStorage,clock),null);
 console.log('PASS: browser controller opt-in and arrival, active journey recovery confirmation, fresh single choice, close/abort without route changes, route switch and end-trip clearing');
})().catch(e=>{console.error(e);process.exitCode=1});
