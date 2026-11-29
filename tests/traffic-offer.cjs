const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {segments,jamAhead}=require('../web/eta.js');
const model=segments({duration:1800,geometry:{coordinates:[[101,3],[101.08,3]]}});
const segment=(start,end,severity='heavy',community=false)=>({
 properties:{severity,community},geometry:{coordinates:[[start,3],[end,3]]},
});
assert.equal(jamAhead(model,0,[segment(101.05,101.06),segment(101.01,101.02,'moderate'),segment(101.01,101.02,'heavy',true)]),null);
const jam=jamAhead(model,0,[segment(101.02,101.03),segment(101.01,101.02)]);
assert.ok(jam.ahead>1000&&jam.ahead<1200);
assert.deepEqual(jam.point,[101.015,3]);
assert.equal(jamAhead(model,1300,[segment(101.01,101.02)]),null);

const app=fs.readFileSync('web/app.js','utf8');
const start=app.indexOf("const trafficOfferPanel=");
const end=app.indexOf('async function rerouteFrom',start);
const route={provider:'TomTom',vehicle:'car',avoidTolls:true};
const alternative={provider:'TomTom',duration:470,geometry:{coordinates:[[101,3],[101.01,3]]},legs:[{steps:[{}]}]};
let now=1000000,applied=0,requests=0,timeout;
const nodes=new Map();
const context={
 $:id=>{if(!nodes.has(id))nodes.set(id,{hidden:true});return nodes.get(id)},
 document:{visibilityState:'visible'},navSession:1,navResume(){},navBackground:false,rerouteBusy:false,rerouteRetry:null,rerouteLast:0,
 selected:0,routes:[route],Date:class extends Date{static now(){return now}},
 lastGPS:{time:now,p:{coords:{latitude:3,longitude:101}}},
 activeDestination:()=>['Destination',3,101.08],
 map:{distance:()=>0},nearestRoad:pos=>({distance:pos[1]===101?0:500}),AbortController,
 setTimeout:(fn,ms)=>{if(ms===30000)timeout=fn;return ms},clearTimeout(){},
 setNavText:(node,text)=>{node.textContent=text},
 applyNavigationRoute(){applied++;vm.runInContext('clearTrafficOffer()',context)},
 window:{
  LapanETA:{trafficOpportunity:()=>({...jam,seconds:720})},
  LapanRouting:{request:async(...args)=>{
   requests++;
   assert.equal(args[2],true);
   assert.equal(args[8],true);
   return {source:'TomTom',routes:[{...alternative,trafficCheckedAt:new Date(now).toISOString()}]};
  }},
 },
};
vm.createContext(context);
vm.runInContext(app.slice(start,end),context);
const check=()=>vm.runInContext('checkTrafficOffer([3,101],10)',context);
(async()=>{
 await check();
 assert.equal(nodes.get('trafficOffer').hidden,false);
 assert.match(nodes.get('trafficOfferMessage').textContent,/Save about 4 min/);
 assert.equal(applied,0,'display never switches routing');
 nodes.get('keepTrafficRoute').onclick();
 assert.equal(nodes.get('trafficOffer').hidden,true);
 await check();
 assert.equal(requests,1,'no repeated offer for the same jam');
 vm.runInContext('checkedTrafficJam=null;lastTrafficCheck=0',context);
 await check();
 timeout();
 nodes.get('useTrafficRoute').onclick();
 assert.equal(applied,0,'expiry keeps the current route');
 vm.runInContext('checkedTrafficJam=null;lastTrafficCheck=0',context);
 await check();
 nodes.get('useTrafficRoute').onclick();
 assert.equal(applied,1,'explicit choice applies the alternative');
 console.log('PASS: red traffic ahead, estimated saving, toll preference, Keep, expiry and explicit acceptance');
})().catch(error=>{console.error(error);process.exitCode=1});
