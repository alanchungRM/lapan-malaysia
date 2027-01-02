import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import '../web/road-restrictions.js';
const require=createRequire(import.meta.url),preview=require('../web/junction-preview.js');
const src=(await readFile('worker/routing.js','utf8'))+'\nexport {alignDelimaRightTurn,normalizeLiveRoute,untouchedTomTomJunctions};';
const {alignDelimaRightTurn,normalizeLiveRoute,untouchedTomTomJunctions,planLiveRoute}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
// Existing surveyed Delima correction, followed by a remote schematic motorway
// exit. The highway sample is synthetic; lane metadata is an original provider fixture.
const coords=[[101.45081,2.97390],[101.45081,2.97430],[101.45079,2.97463],[101.45078,2.97473],
 [101.45078,2.97478],[101.45087,2.97480],[101.45088,2.97473],[101.45090,2.97464],
 [101.45109,2.97463],[101.45336,2.97466],[101.45546,2.97467],[101.45682,2.97467],
 [101.45713,2.97472],[101.45714,2.97474],[101.45715,2.97477],[101.45717,2.97479],
 [101.45729,2.97480],[101.45811,2.97477],
 [101.463,2.97477],[101.468,2.97477],[101.470,2.97477],[101.471,2.97477],[101.472,2.97477],[101.473,2.97477],
 [101.473,2.976],[101.473,2.978]];
const points=coords.map(([longitude,latitude])=>({longitude,latitude}));
const rows=[[0,'DEPART',0,0],[2,'TURN_RIGHT',80,8],[12,'ROUNDABOUT',800,85],
 [17,'STRAIGHT',900,100,{street:'E5 approach',roadNumbers:['E5']}],
 [23,'EXIT_LEFT',2500,220,{street:'E5 exit',signpostText:'Puchong',exitNumber:'507'}],[25,'ARRIVE',2900,250]];
const fixture={legs:[{points}],summary:{lengthInMeters:2900,travelTimeInSeconds:250,trafficDelayInSeconds:0},guidance:{instructions:rows.map(([pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds,extra])=>({pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds,point:points[pointIndex],...(maneuver==='ROUNDABOUT'?{roundaboutExitNumber:2}:{}),...extra}))},sections:[
 {sectionType:'MOTORWAY',startPointIndex:17,endPointIndex:23},
 {sectionType:'LANES',startPointIndex:19,endPointIndex:23,lanes:[{directions:['SLIGHT_LEFT'],follow:'SLIGHT_LEFT'},{directions:['STRAIGHT']}]}]};
const corrected=alignDelimaRightTurn(fixture);
assert.notEqual(corrected,fixture,'real Delima correction applied');
const normalized=normalizeLiveRoute(corrected,new Date().toISOString(),true,fixture),steps=normalized.legs[0].steps;
const ix=steps.findIndex(s=>s.exits==='507'),exit=steps[ix];
assert.ok(ix>0);assert.equal(exit.junctionSuppressed,undefined);assert.equal(exit.junction.sign,'Puchong');assert.equal(exit.junction.motorwayBefore,true);
assert.deepEqual(exit.junction.lanes,[{directions:['SLIGHT_LEFT'],recommended:['SLIGHT_LEFT']},{directions:['STRAIGHT'],recommended:[]}]);
assert.equal(steps[1].junctionSuppressed,true,'corrected Delima turn remains suppressed');assert.equal(steps[2].junctionSuppressed,true,'corrected roundabout remains suppressed');
assert.equal(preview.direction(steps[ix-1],exit),'left','remote original exit remains visible');
const legacy=normalizeLiveRoute(corrected,new Date().toISOString(),false,fixture);assert.ok(legacy.legs[0].steps.every(s=>!Object.hasOwn(s,'junction')&&!Object.hasOwn(s,'junctionSuppressed')),'legacy request omitted metadata');
const old=normalizeLiveRoute(corrected,new Date().toISOString(),true,true);assert.equal(old.legs[0].steps[ix].junctionSuppressed,true,'prior blanket suppression reproduced');
// Changes outside the immediate junction but inside the original lane section
// invalidate lane data while retaining the independently proved sign/road.
const cPoints=corrected.legs[0].points,rawExit=corrected.guidance.instructions.find(s=>s.exitNumber==='507');
const rawPrev=corrected.guidance.instructions[corrected.guidance.instructions.indexOf(rawExit)-1];
function variant(index,lonOffset){const ps=cPoints.slice();ps[index]={...ps[index],longitude:ps[index].longitude+lonOffset};return {...corrected,legs:[{...corrected.legs[0],points:ps}]}}
const changedLane=variant(cPoints.indexOf(points[19]),.00005);
const safelyReduced=untouchedTomTomJunctions(fixture,changedLane)(rawExit,rawPrev);
assert.ok(safelyReduced);assert.equal(safelyReduced.sign,'Puchong');assert.deepEqual(safelyReduced.lanes,[],'altered lane span cannot inherit provider recommendations');
const changedApproach=variant(rawExit.pointIndex-1,.00005);
assert.equal(untouchedTomTomJunctions(fixture,changedApproach)(rawExit,rawPrev),null,'adjusted edge near exit suppresses entire preview');
assert.equal(untouchedTomTomJunctions(fixture,corrected)({...rawExit,signpostText:'Wrong exit'},rawPrev),null);
assert.equal(untouchedTomTomJunctions(fixture,corrected)(rawExit,{...rawPrev,roadNumbers:['E11']}),null);
// Real planLiveRoute path retains verified remote data without more API calls.
let hits=0;const oldFetch=globalThis.fetch;
globalThis.fetch=async()=>{hits++;return Response.json({routes:[fixture]})};
try{
 const res=await planLiveRoute(new Request('https://test/api/route',{method:'POST',headers:{'x-lapan-junction-preview':'1'},body:JSON.stringify({from:coords[0],to:coords.at(-1),alternatives:false})}),{TOMTOM_API_KEY:'fixture'});
 assert.equal(res.status,200);
 const route=(await res.json()).routes[0],remote=route.legs[0].steps.find(s=>s.exits==='507');
 assert.equal(remote.junction.sign,'Puchong');assert.equal(remote.junction.lanes.length,2);
 assert.equal(route.legs[0].steps[1].junctionSuppressed,true);
 assert.deepEqual(route.geometry.coordinates,normalized.geometry.coordinates);
 assert.equal(hits,1);
}finally{globalThis.fetch=oldFetch}
console.log('PASS: localized Delima geometry correction retains independently proven E5 remote sign/lane data; changed local or lane span fails closed; route planner uses no additional provider requests');
