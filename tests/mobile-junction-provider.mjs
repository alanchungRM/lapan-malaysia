import assert from 'node:assert/strict';
import '../web/road-restrictions.js';
import {readFile} from 'node:fs/promises';
const load=async path=>import('data:text/javascript;base64,'+Buffer.from(await readFile(path,'utf8')).toString('base64'));
const {planLiveRoute}=await load('worker/routing.js');
const coords=[[101.7,3.1],[101.7,3.101],[101.699,3.102]],points=coords.map(([longitude,latitude])=>({longitude,latitude}));
const fixture={legs:[{points}],summary:{lengthInMeters:300,travelTimeInSeconds:60},guidance:{instructions:[
 {pointIndex:0,point:points[0],maneuver:'DEPART',routeOffsetInMeters:0,travelTimeInSeconds:0},
 {pointIndex:1,point:points[1],maneuver:'KEEP_LEFT',street:'Lebuhraya Test',roadNumbers:['E9'],signpostText:'Pusat Bandaraya',exitNumber:'12',routeOffsetInMeters:140,travelTimeInSeconds:30},
 {pointIndex:2,point:points[2],maneuver:'ARRIVE',routeOffsetInMeters:300,travelTimeInSeconds:60}]},
 sections:[{sectionType:'LANES',startPointIndex:0,endPointIndex:1,lanes:[{directions:['SLIGHT_LEFT'],follow:'SLIGHT_LEFT'},{directions:['STRAIGHT']}]},{sectionType:'MOTORWAY',startPointIndex:0,endPointIndex:1}]};
let calls=0,mode='valid',mobile=true;const old=globalThis.fetch;
globalThis.fetch=async url=>{calls++;assert.equal(new URL(url).searchParams.getAll('sectionType').includes('lanes'),mobile);assert.equal(new URL(url).searchParams.getAll('sectionType').includes('motorway'),mobile);
 const r=structuredClone(fixture);if(mode==='wrong-index')r.sections[0].endPointIndex=2;if(mode==='wrong-follow')r.sections[0].lanes[0].follow='RIGHT';if(mode==='absent')r.sections=[];
 return Response.json({routes:[r]})};
try{
 for(const option of ['valid','wrong-index','wrong-follow','absent']){
  mode=option;const response=await planLiveRoute(new Request('https://test/api/route',{method:'POST',headers:{'user-agent':'LapanMy-AndroidAuto/1','x-lapan-junction-preview':'1'},body:JSON.stringify({from:coords[0],to:coords[2],alternatives:false,refresh:true})}),{TOMTOM_API_KEY:'fixture'});
  assert.equal(response.status,200);const step=(await response.json()).routes[0].legs[0].steps[1];assert.equal(step.junction.sign,'Pusat Bandaraya');assert.equal(step.junction.lanes.length,option==='valid'?2:0);assert.equal(step.exits,'12');assert.equal(step.junction.motorwayBefore,option==='absent'?undefined:true);assert.equal(step.junction.motorwayAfter,undefined);
 }
 mobile=false;const publicResponse=await planLiveRoute(new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:coords[0],to:coords[2],alternatives:false,refresh:true})}),{TOMTOM_API_KEY:'fixture'});
 assert.equal(publicResponse.status,200);assert.equal((await publicResponse.json()).routes[0].legs[0].steps[1].junction,undefined);
 assert.equal(calls,5,'lane metadata requested in existing mobile route call only');
}finally{globalThis.fetch=old}
console.log('PASS: actual TomTom sign and lane metadata, missing/wrong section handling, no extra requests');
