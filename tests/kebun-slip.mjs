import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../web/road-restrictions.js';
const source=(await readFile('worker/routing.js','utf8'))+'\n'+(await readFile('worker/valhalla.js','utf8'))+'\n'+(await readFile('worker/traffic.js','utf8'))+'\nexport {kebunSlipPath,kebunSlipCorrection,protectedCorrectionRanges,kebunSlipTrafficFilter,normalizeLiveRoute};';
const {kebunSlipPath,kebunSlipCorrection,protectedCorrectionRanges,kebunSlipTrafficFilter,normalizeLiveRoute,planLiveRoute}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
// Public OSM junction and directed main-lane path, not a personal journey.
const rawCoords=[
 [101.50520,2.97942],[101.50565,2.979448],[101.5057057,2.979451],[101.5066452,2.9794951],
 [101.5067929,2.979502],[101.50673,2.9796015],[101.5065697,2.979885],[101.5065281,2.9799586],
 [101.5063482,2.9802767],[101.5062354,2.9804762],[101.5060445,2.9808138]
];
const distance=(a,b)=>111320*Math.hypot((a[0]-b[0])*.99865,a[1]-b[1]);
function make(coords=rawCoords,maneuver='TURN_LEFT',street='Jalan Kebun'){
 const points=coords.map(([longitude,latitude])=>({longitude,latitude}));
 const along=[0];for(let i=1;i<coords.length;i++)along.push(along[i-1]+distance(coords[i-1],coords[i]));
 const metres=Math.round(along.at(-1)),time=90;
 const instructions=[[0,'DEPART'],[4,maneuver],[coords.length-1,'ARRIVE']].map(([i,m])=>({pointIndex:i,point:points[i],maneuver:m,routeOffsetInMeters:Math.round(along[i]),travelTimeInSeconds:Math.round(time*along[i]/along.at(-1)),...(i===4?{street,roadNumbers:['B3']}: {})}));
 return {legs:[{points}],summary:{lengthInMeters:metres,travelTimeInSeconds:time,trafficDelayInSeconds:12},guidance:{instructions},sections:[{sectionType:'TRAFFIC',simpleCategory:'JAM',magnitudeOfDelay:2,startPointIndex:0,endPointIndex:coords.length-1}]};
}
const raw=make(),fixed=kebunSlipCorrection(raw);
assert.notEqual(fixed,raw,'main turn enters mapped slip lane');
assert.equal(fixed.kebunSlip,true);
const shape=fixed.legs[0].points.map(({longitude,latitude})=>[longitude,latitude]);
const at=shape.findIndex(p=>p[0]===kebunSlipPath[0][0]&&p[1]===kebunSlipPath[0][1]);
assert.deepEqual(shape.slice(at,at+kebunSlipPath.length),kebunSlipPath,'verified geometry retained exactly');
assert.ok(!shape.some(p=>p[0]===rawCoords[4][0]&&p[1]===rawCoords[4][1]),'main signal bypassed');
assert.deepEqual(fixed.guidance.instructions[1].point,{longitude:kebunSlipPath[1][0],latitude:kebunSlipPath[1][1]});
assert.ok(fixed.guidance.instructions[1].routeOffsetInMeters<raw.guidance.instructions[1].routeOffsetInMeters-60,'turn cue moved earlier');
assert.ok(fixed.summary.lengthInMeters<raw.summary.lengthInMeters,'distance adjusted');
assert.equal(fixed.summary.travelTimeInSeconds,raw.summary.travelTimeInSeconds,'conservative provider ETA');
assert.equal(fixed.guidance.instructions.at(-1).routeOffsetInMeters,fixed.summary.lengthInMeters);
const ranges=protectedCorrectionRanges(raw,fixed);assert.equal(ranges.length,1);
const {start,end}=ranges[0];assert.ok(start<at&&end>=at+kebunSlipPath.length);
assert.ok(fixed.sections.every(s=>s.endPointIndex<=start||s.startPointIndex>=end),'no traffic colour transferred to corrected road');
const canonical=normalizeLiveRoute(fixed,new Date().toISOString());
assert.deepEqual(canonical.legs[0].steps[1].maneuver.location,kebunSlipPath[1]);
assert.equal(canonical.legs[0].steps[1].maneuver.modifier,'left');
assert.equal(globalThis.LapanRoadRestrictions.blocked(shape),false);
// Small source offsets, incorrect maneuvers, already-correct geometry and
// reported conflicting route sections must not lead to unsafe replacements.
const offset=make(rawCoords.map(([x,y])=>[x,y+.00002]));assert.equal(kebunSlipCorrection(offset).kebunSlip,true);
for(const bad of [make(rawCoords,'TURN_RIGHT'),make(rawCoords,'TURN_LEFT','Jalan Sungai Renggam 32/1'),make(rawCoords.slice().reverse()),make(rawCoords.map(([x,y])=>[x,y+.00035]))])assert.equal(kebunSlipCorrection(bad),bad);
const closed=make();closed.sections.push({sectionType:'TRAFFIC',simpleCategory:'ROAD_CLOSURE',startPointIndex:3,endPointIndex:5});assert.equal(kebunSlipCorrection(closed),closed);
const tolled=make();tolled.sections.push({sectionType:'TOLL',startPointIndex:2,endPointIndex:5});assert.equal(kebunSlipCorrection(tolled),tolled);
assert.equal(kebunSlipCorrection(fixed),fixed,'idempotent');
const traffic=[{severity:'heavy',geometry:{type:'LineString',coordinates:rawCoords}}];
const filtered=kebunSlipTrafficFilter(shape,rawCoords,traffic);assert.equal(filtered.unverified,true);assert.ok(filtered.sections.length<3);assert.ok(filtered.sections.every(s=>s.geometry.coordinates.every(p=>!kebunSlipPath.some(marker=>marker[0]===p[0]&&marker[1]===p[1]))));
assert.equal(kebunSlipTrafficFilter(shape,shape,traffic).unverified,false);
assert.equal(kebunSlipTrafficFilter(rawCoords,rawCoords,traffic).unverified,false);
console.log('PASS: verified one-way slip path, early left cue, timing/distance, protected correction, direction/scope/closure/toll/offset guards and reconstructed traffic filter');
// Server integration: stage hybrid only, preserve provider guidance and
// protected link when map matching is unavailable.
const env={TOMTOM_API_KEY:'fixture',TOMTOM_GEOMETRY_MODE:'hybrid',LAPAN_ENVIRONMENT:'production'};
const request=(vehicle='car')=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:rawCoords[0],to:rawCoords.at(-1),alternatives:false,vehicle})});
let calls=0;globalThis.fetch=async(url)=>{if(new URL(url).hostname==='api.tomtom.com')return Response.json({routes:[raw]});calls++;return Response.json({error:'offline'},{status:503})};
const staged=await (await planLiveRoute(request(),env)).json();
assert.equal(staged.routes[0].kebunSlip,true);assert.deepEqual(staged.routes[0].geometry.coordinates,shape);
assert.equal(staged.routes[0].trafficDelay,null);assert.equal(staged.routes[0].duration,90);assert.ok(calls<=1);
const full=await (await planLiveRoute(request(),{...env,TOMTOM_GEOMETRY_MODE:'full'})).json();
assert.equal(full.routes[0].kebunSlip,undefined);assert.deepEqual(full.routes[0].geometry.coordinates,rawCoords);
const prod=await (await planLiveRoute(request(),{...env,LAPAN_ENVIRONMENT:'unrecognized'})).json();
assert.equal(prod.routes[0].kebunSlip,undefined);
const moto=await (await planLiveRoute(request('motorcycle'),env)).json();
assert.equal(moto.routes[0].kebunSlip,undefined);
console.log('PASS: production hybrid Car only, correction survives match fallback, unrecognized/full/motorcycles unchanged');
