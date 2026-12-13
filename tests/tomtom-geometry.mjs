import '../web/road-restrictions.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async path=>import('data:text/javascript;base64,'+Buffer.from(await readFile(path,'utf8')).toString('base64'));
const {planLiveRoute}=await load('worker/routing.js'),{trafficETA}=await load('worker/traffic.js');
const coords=[[101.6861234,3.1341234],[101.6887654,3.1354321],[101.6909876,3.1369876]];
const points=coords.map(([longitude,latitude])=>({longitude,latitude}));
const fixture={legs:[{points}],summary:{lengthInMeters:500,travelTimeInSeconds:90,trafficDelayInSeconds:10},guidance:{instructions:[{pointIndex:0,point:points[0],maneuver:'DEPART',routeOffsetInMeters:0,travelTimeInSeconds:0},{pointIndex:1,point:points[1],maneuver:'TURN_RIGHT',routeOffsetInMeters:250,travelTimeInSeconds:45},{pointIndex:2,point:points[2],maneuver:'ARRIVE',routeOffsetInMeters:500,travelTimeInSeconds:90}]},sections:[{sectionType:'TRAFFIC',simpleCategory:'JAM',startPointIndex:0,endPointIndex:2,magnitudeOfDelay:3}]};
const calls=[],orig=globalThis.fetch;
globalThis.fetch=async(url)=>{calls.push(new URL(url).searchParams.get('coordinatePrecision'));return Response.json({routes:[fixture]})};
const env={TOMTOM_API_KEY:'fixture'},plan=()=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:coords[0],to:coords[2],alternatives:true})}),traffic=()=>new Request('https://test/api/traffic-eta',{method:'POST',body:JSON.stringify({coordinates:coords})});
for(const mode of ['full','original','full']){
 const settings={...env,TOMTOM_GEOMETRY_MODE:mode};
 const p=await planLiveRoute(plan(),settings);assert.equal(p.status,200);
 const route=(await p.json()).routes[0];assert.deepEqual(route.geometry.coordinates,coords);assert.deepEqual(route.trafficSections[0].geometry.coordinates,coords);
 assert.deepEqual(route.legs[0].steps[1].maneuver.location,coords[1]);
 const t=await trafficETA(traffic(),settings);assert.equal(t.status,200);assert.deepEqual((await t.json()).trafficSections[0].geometry.coordinates,coords);
}
assert.deepEqual(calls,['full','full','default','default'],'geometry modes separate route and traffic caches; full reused');
globalThis.fetch=orig;
console.log('PASS: TomTom full/default precision, seven-decimal geometry, guidance and traffic indices, independent caches');
