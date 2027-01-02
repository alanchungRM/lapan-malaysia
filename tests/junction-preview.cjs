const assert=require('node:assert/strict'),fs=require('node:fs');
const {direction,threshold,createController,panelData,highwayContext,expresswayRefs}=require('../web/junction-preview.js');
const j=[101,3],prev={geometry:{coordinates:[[101,2.999],j]}},step=(modifier,to,type='turn',location=j)=>({ref:'E9',junction:{motorwayAfter:true},maneuver:{type,modifier,location},geometry:{coordinates:[location,to]}});
const left=step('left',[100.999,3]),right=step('right',[101.001,3]);
assert.equal(direction(prev,left),'left');
assert.equal(direction(prev,right),'right');
assert.equal(direction(prev,step('left',[101.001,3])),null,'wrong turn geometry rejected');
assert.equal(direction(prev,step('left',[101,3.001])),null,'straight geometry rejected');
assert.equal(direction(prev,step('left',[100.999,3],'fork')),null,'ambiguous fork omitted');
assert.equal(direction(prev,step('left',[100.999,3],'roundabout')),null);
assert.equal(direction(prev,step('left',[100.999,3],'end of road')),'left');
assert.equal(direction(prev,step('left',[100.999,3],'turn',[101.01,3])),null,'disconnected approach');
assert.equal(direction(null,left),null);
assert.equal(threshold(0),150);assert.equal(threshold(null),150);assert.equal(threshold(40),250);
let painted=[],timers=new Map(),n=0,store=new Map();
const clock={set(fn){timers.set(++n,fn);return n},clear(id){timers.delete(id)}};
const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
const c=createController({paint:s=>painted.push(s),clock,storage});
const route={},input={route,index:1,previous:prev,step:left,distance:200,accuracy:10,speed:5};
c.update(input);assert.deepEqual(painted,[],'too distant at low speed');
c.update({...input,distance:140});assert.equal(painted.at(-1),'left');
c.update({...input,distance:165});assert.equal(painted.at(-1),'left','small GPS distance jitter does not flash');
c.update({...input,distance:180});assert.equal(painted.at(-1),null);
c.update({...input,distance:230,speed:35});assert.equal(painted.at(-1),'left','earlier for faster approach');
c.update({...input,distance:40,accuracy:60});assert.equal(painted.at(-1),null,'weak fix');
c.update({...input,distance:10});assert.equal(painted.at(-1),'left');
c.dismiss();assert.equal(painted.at(-1),null);
const count=painted.length;c.update({...input,distance:10});assert.equal(painted.length,count,'dismiss only this maneuver');
c.update({...input,index:2,step:right,distance:100});assert.equal(painted.at(-1),'right');
c.update({...input,index:2,step:right,distance:4});assert.equal(painted.at(-1),null,'completed turn');
c.update({...input,route:{},distance:110});assert.equal(painted.at(-1),'left');
const expiry=[...timers.values()][0];expiry();assert.equal(painted.at(-1),null,'stale fix');
c.update({...input,distance:100});c.setEnabled(false);assert.equal(painted.at(-1),null);assert.equal(c.enabled(),false);
assert.equal(createController({paint(){},clock,storage}).enabled(),false,'sticky preference');
c.setEnabled(true);c.update({...input,distance:100});assert.equal(painted.at(-1),'left');c.reset();assert.equal(painted.at(-1),null);
assert.equal(createController({paint(){throw Error('native shell must stay untouched')},clock,storage,available:false}).enabled(),false);
const html=fs.readFileSync('web/index.html','utf8'),app=fs.readFileSync('web/app.js','utf8'),css=fs.readFileSync('web/drive-ui.css','utf8');
assert.match(html,/id="junctionPreview"[^>]* hidden/);assert.match(html,/Illustrative junction/);assert.match(html,/id="showJunctionPreview"/);assert.match(html,/src="junction-preview.js"/);
assert.match(app,/LapanJunctionPreview\?\.update\(\{route:routes\[selected\],index:next,previous:steps\[next-1\],step:s,distance:remaining,accuracy,speed:p.coords.speed\}\)/);
assert.match(app,/function releaseGPS\(\)\{cleanupNavigation\(\(\)=>window.LapanJunctionPreview\?\.hide/);
assert.match(app,/function endGuidance\(\)\{window.LapanWebJourney\?\.end\(\);cleanupNavigation\(\(\)=>window.LapanJunctionPreview\?\.reset/);
assert.match(css,/data-junction-no-room/);assert.match(css,/data-direction="right"/);assert.match(css,/reportAsk:not\(\.hidden\)/);
console.log('PASS: left/right geometry, route lifecycle, speed threshold, dismissal, stale/weak fix, setting persistence and web wiring');

const ramp=step('left',[100.999,3.001],'off ramp');ramp.name='Lebuhraya Sungai Besi';ramp.ref='E9';ramp.exits='230';ramp.junction={sign:'Pusat Bandaraya',lanes:[{directions:['SLIGHT_LEFT'],recommended:['SLIGHT_LEFT']},{directions:['STRAIGHT'],recommended:[]}]};
assert.equal(direction(prev,ramp),'left');assert.equal(panelData(ramp,'left').sign,'Pusat Bandaraya');assert.equal(panelData(ramp,'left').branch,true);
assert.deepEqual(panelData(ramp,'right').lanes,[],'contradictory lane recommendation omitted');
assert.deepEqual(panelData({name:'Real Road'},'left').lanes,[]);assert.equal(panelData({name:'Real Road'},'left').sign,'');
assert.equal(direction(prev,{...ramp,junctionSuppressed:true}),null);assert.equal(direction(prev,{...ramp,maneuver:{...ramp.maneuver,modifier:'right'}}),null);
assert.equal(direction(prev,{...ramp,junction:undefined,exits:''}),null);
console.log('PASS: signed ramps, real sign text, safe lane fallback and contradictory geometry rejection');

// Local junctions, state/federal numbers and highway-like names alone cannot trigger.
const local={...left,ref:'5',name:'Jalan Kasuarina',junction:{sign:'Klang',lanes:[]}};
assert.equal(direction(prev,local),null);assert.equal(direction(prev,{...local,ref:''}),null);
assert.equal(direction(prev,{...left,junction:{}}),null,'ordinary turn needs motorway evidence even when next significant road is E9');
assert.deepEqual(expresswayRefs('E9;AH2;5;E 12'),['E9','E12']);
assert.deepEqual(expresswayRefs('EXIT 9;FT5;9;AH2'),[]);
const approach={...prev,ref:'E9',junction:{motorwayAfter:true}};
const exit={...ramp,ref:'',name:'Jalan Tun Razak',junction:{sign:'Pusat Bandaraya',motorwayBefore:true,lanes:[]}};
assert.equal(direction(approach,exit),'left');assert.deepEqual(highwayContext(approach,exit),{refs:['E9'],from:true});
assert.equal(direction({...approach,junction:{}},{...exit,junction:{sign:'Pusat Bandaraya'}}),null,'previous ref alone is not proof of highway exit');
assert.equal(direction(approach,{...local,maneuver:{...local.maneuver,type:'fork'}}),null,'city fork after highway must not trigger');
assert.deepEqual(panelData(ramp,'left',approach).highway,{refs:['E9'],from:false});
assert.deepEqual(panelData(exit,'left',approach).highway,{refs:['E9'],from:true});
// Controller rejects local turns regardless of GPS speed and distance.
c.setEnabled(true);c.reset();c.update({...input,step:local,distance:100,speed:35});assert.equal(painted.at(-1),null);
console.log('PASS: numbered expressway-only eligibility, source highway exit labels, local roads suppressed');

// Production must expose the actual navigation preview, not the standalone synthetic demo.
const previewJs=fs.readFileSync('web/junction-preview.js','utf8'),i18n=fs.readFileSync('web/i18n-ms.js','utf8');
for(const source of [html,previewJs,css,i18n])assert.doesNotMatch(source,/openJunctionSimulation|junctionSimulation|junctionSimSlot|junctionDemoCard|Test junction preview|junction-sim-/);
console.log('PASS: production standalone simulation removed, actual navigation preview retained');

// A true signed Malaysian motorway exit can be much shallower than 8 degrees.
// Only matching recommended provider lanes and explicit motorway evidence allow it.
const shallow={...ramp,geometry:{coordinates:[j,[100.99997,3.0006]]},junction:{...ramp.junction,motorwayBefore:true}};
assert.equal(direction(prev,shallow),'left','verified shallow signed exit must appear');
assert.equal(direction(prev,{...shallow,junction:{...shallow.junction,lanes:[]}}),null,'do not infer shallow fork without verified matching lanes');
assert.equal(direction(prev,{...shallow,junction:{...shallow.junction,motorwayBefore:false,motorwayAfter:false}}),null,'no motorway evidence');
assert.equal(direction(prev,{...shallow,ref:'5'}),null,'still only verified E roads');
assert.equal(direction(prev,{...shallow,geometry:{coordinates:[j,[101.00003,3.0006]]}}),null,'opposite geometry rejected despite lane data');
assert.equal(direction(prev,{...shallow,geometry:{coordinates:[j,[101,3.0006]]}}),null,'straight geometry rejected');
console.log('PASS: shallow motorway exits require matching recommended lanes and motorway proof');
