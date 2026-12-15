import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import '../web/road-restrictions.js';
const require=createRequire(import.meta.url),math=require('../web/drive.js');
const source=(await readFile('worker/routing.js','utf8'))+'\n'+(await readFile('worker/valhalla.js','utf8'))+'\nexport {validateHybridGeometry,alignTomTomGeometry,hybridTrace,protectedCorrectionRanges,alignDelimaRightTurn};';
const {planLiveRoute,validateHybridGeometry,alignTomTomGeometry,hybridTrace}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const original=[[101.68,3.13],[101.681,3.13],[101.682,3.13]],matched=original.map(([lon,lat])=>[lon,lat+.00005]);
let accepted=validateHybridGeometry(original,matched);
assert.ok(accepted,'accept near, ordered geometry');
assert.equal(accepted.displayOffsets[0],0);
assert.ok(accepted.displayOffsets.every((v,i)=>!i||v>=accepted.displayOffsets[i-1]));
const diagnostic={};
assert.equal(validateHybridGeometry(original,matched.map(([x,y])=>[x,y+.0004]),diagnostic),null,'reject displaced route');
assert.equal(diagnostic.reason,'endpoint-offset');
const trace=hybridTrace(original);assert.deepEqual(trace[0],original[0]);assert.deepEqual(trace.at(-1),original.at(-1));assert.ok(trace.length>3,'fill sparse trace');assert.ok(trace.every((p,i)=>!i||math.distance(p,trace[i-1])<=25.01));
const corner=[[101.68,3.13],[101.681,3.13],[101.681,3.131]];assert.ok(hybridTrace(corner).some(p=>p[0]===corner[1][0]&&p[1]===corner[1][1]),'preserve turns');
assert.equal(validateHybridGeometry(original,matched.slice().reverse()),null,'reject reverse route');
assert.equal(validateHybridGeometry(original,[matched[0],[101.681,3.131],matched[2]]),null,'reject detour');
const route={geometry:{type:'LineString',coordinates:original},geometryAlignment:'matched',...accepted};
const progress=math.routeProgress(original,[],route),dist=progress.update(original[1],5);
assert.deepEqual(progress.position(dist),original[1]);
assert.ok(Math.abs(progress.displayPosition(dist)[1]-matched[1][1])<1e-9);
assert.ok(progress.remaining(dist).every(p=>Math.abs(p[1]-matched[1][1])<1e-9));
const traffic={type:'FeatureCollection',features:[{type:'Feature',properties:{color:'red'},geometry:{type:'LineString',coordinates:original}}]};
const overlaid=progress.traffic(traffic)(dist);
assert.equal(overlaid.features.length,1);
assert.ok(overlaid.features[0].geometry.coordinates.every(p=>Math.abs(p[1]-matched[1][1])<1e-9));
// encode polyline6 to exercise actual match adapter + TomTom route response
function encode(coords){let last=[0,0],out='';for(const [lon,lat]of coords){const next=[Math.round(lat*1e6),Math.round(lon*1e6)];for(let i=0;i<2;i++){const delta=next[i]-last[i];let v=delta<0?~(delta<<1):delta<<1;while(v>=32){out+=String.fromCharCode((32|(v&31))+63);v>>=5}out+=String.fromCharCode(v+63)}last=next}return out}
const pts=original.map(([longitude,latitude])=>({longitude,latitude})),fixture={legs:[{points:pts}],summary:{lengthInMeters:222,travelTimeInSeconds:30,trafficDelayInSeconds:10},guidance:{instructions:[{pointIndex:0,point:pts[0],maneuver:'DEPART',routeOffsetInMeters:0,travelTimeInSeconds:0},{pointIndex:2,point:pts[2],maneuver:'ARRIVE',routeOffsetInMeters:222,travelTimeInSeconds:30}]},sections:[{sectionType:'TRAFFIC',simpleCategory:'JAM',startPointIndex:0,endPointIndex:2,magnitudeOfDelay:3}]};
let tomtomCalls=0,matchCalls=0;
globalThis.fetch=async(url,options)=>{
 const u=new URL(url);
 if(u.hostname==='api.tomtom.com'){tomtomCalls++;assert.equal(u.searchParams.get('coordinatePrecision'),'full');return Response.json({routes:[fixture,fixture]})}
 assert.equal(u.pathname,'/trace_route');matchCalls++;assert.equal(options.headers['X-Client-Id'],'lapan-navigation');assert.equal(JSON.parse(options.body).shape_match,'map_snap');assert.ok(JSON.parse(options.body).shape.length>original.length);assert.equal(options.redirect,'manual');
 return Response.json({trip:{status:0,summary:{has_toll:false},legs:[{shape:encode(matched)}]}});
};
const env={TOMTOM_API_KEY:'fixture',TOMTOM_GEOMETRY_MODE:'hybrid',LAPAN_ENVIRONMENT:'production'},request=()=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:original[0],to:original[2],alternatives:true})});
const data=await (await planLiveRoute(request(),env)).json();
assert.equal(data.routes[0].geometryAlignment,'matched');assert.equal(data.routes[1].geometryAlignment,'fallback');
assert.deepEqual(data.routes[0].geometry.coordinates,original);
assert.deepEqual(data.routes[0].trafficSections[0].geometry.coordinates,original);
assert.equal(data.routes[0].duration,30);
assert.equal(matchCalls,1);
await planLiveRoute(request(),env);assert.equal(matchCalls,1);assert.equal(tomtomCalls,1);
const prod=await (await planLiveRoute(request(),{...env,LAPAN_ENVIRONMENT:'unrecognized'})).json();
assert.equal(prod.routes[0].geometryAlignment,undefined);assert.equal(matchCalls,1);
assert.equal((await alignTomTomGeometry(env,route,{vehicle:'motorcycle'})).geometryAlignment,'fallback');
console.log('PASS: production hybrid match, original geometry/traffic/ETA, display progress, divergence rejection, alternative fallback, separate cache');

const mod=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#rejection');
globalThis.fetch=async()=>Response.json({error:'fixture'}, {status:400});
assert.equal((await mod.alignTomTomGeometry(env,route,{})).alignmentReason,'trace-rejected');
const timed=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#timeout');
globalThis.fetch=async()=>{throw new DOMException('fixture','TimeoutError')};
assert.equal((await timed.alignTomTomGeometry(env,route,{})).alignmentReason,'timeout');
const {alignmentLabel}=require('../web/routing.js');
assert.match(alignmentLabel({geometryAlignment:'fallback',alignmentReason:'local-correction'}),/manual road correction/);
assert.match(alignmentLabel({geometryAlignment:'fallback',alignmentReason:'timeout'}),/timed out/);
const banner={textContent:'STAGING · v1.0.51 · TomTom PRIMARY',dataset:{}};
globalThis.document={querySelector:selector=>selector==='.staging-build'?banner:null};
globalThis.LapanRouting.stagingAlignment({geometryAlignment:'fallback',alignmentReason:'timeout'});
assert.match(banner.textContent,/STAGING · v1.0.51.*timed out/);
globalThis.LapanRouting.stagingAlignment(null);
assert.equal(banner.textContent,'STAGING · v1.0.51 · TomTom PRIMARY');
delete globalThis.document;
console.log('PASS: resampled traces, precise rejection/timeout reasons, staging-only banner and reset');

// Same surveyed correction fixture exercised by the road restriction suite.
// Extra offset is simulated away from the protected junction; no real trip data.
const correctionSource=[[101.45081,2.97390],[101.45081,2.97430],[101.45079,2.97463],[101.45078,2.97473],
 [101.45078,2.97478],[101.45087,2.97480],[101.45088,2.97473],[101.45090,2.97464],
 [101.45109,2.97463],[101.45336,2.97466],[101.45546,2.97467],[101.45682,2.97467],
 [101.45713,2.97472],[101.45714,2.97474],[101.45715,2.97477],[101.45717,2.97479],
 [101.45729,2.97480],[101.45811,2.97477]];
const correctionPoints=correctionSource.map(([longitude,latitude])=>({longitude,latitude}));
const correctionFixture={legs:[{points:correctionPoints}],summary:{lengthInMeters:900,travelTimeInSeconds:100,trafficDelayInSeconds:0},guidance:{instructions:[
 [0,'DEPART',0,0],[2,'TURN_RIGHT',80,8],[12,'ROUNDABOUT',800,85],[17,'ARRIVE',900,100]
].map(([pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds])=>({pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds,point:correctionPoints[pointIndex],...(maneuver==='ROUNDABOUT'?{roundaboutExitNumber:2}:{})}))},sections:[]};
const segmented=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#segmented');
const corrected=segmented.alignDelimaRightTurn(correctionFixture);
assert.notEqual(corrected,correctionFixture);
const protectedRanges=segmented.protectedCorrectionRanges(correctionFixture,corrected);
assert.equal(protectedRanges.length,1);
const canonical=corrected.legs[0].points.map(({longitude,latitude})=>[longitude,latitude]);
const protectedPoints=canonical.slice(protectedRanges[0].start,protectedRanges[0].end+1);
assert.ok(protectedPoints.length>5);
let traceCalls=[];
globalThis.fetch=async(url,options)=>{
 const u=new URL(url);
 if(u.hostname==='api.tomtom.com')return Response.json({routes:[correctionFixture]});
 const input=JSON.parse(options.body).shape.map(({lon,lat})=>[lon,lat]);
 traceCalls.push(input);
 // Offset the first section west by 3 m and the exit section north by 3 m.
 const before=input[0][0]<101.451;
 const output=input.map(([lon,lat])=>[lon+(before?-.000027:0),lat+(before?0:.000027)]);
 return Response.json({trip:{status:0,summary:{has_toll:false},legs:[{shape:encode(output)}]}});
};
const correctionRequest=()=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:correctionSource[0],to:correctionSource.at(-1),alternatives:false})});
const segmentedResponse=await (await segmented.planLiveRoute(correctionRequest(),env)).json();
const partial=segmentedResponse.routes[0];
assert.equal(partial.geometryAlignment,'partial',JSON.stringify({reason:partial.alignmentReason,traceCalls:traceCalls.length}));
assert.equal(partial.alignmentStartMatched,true);
assert.deepEqual(partial.geometry.coordinates,canonical,'canonical corrected routing line remains unchanged');
assert.ok(traceCalls.length>=1&&traceCalls.length<=2);
assert.ok(traceCalls[0].every(([lon,lat])=>lon<101.451),'trace excludes corrected eastbound section');
const display=partial.displayGeometry.coordinates,where=display.findIndex(p=>p[0]===protectedPoints[0][0]&&p[1]===protectedPoints[0][1]);
assert.ok(where>=0,'first protected anchor retained exactly');
assert.deepEqual(display.slice(where,where+protectedPoints.length),protectedPoints,'all protected points retained exactly in order');
assert.ok(math.distance(display[0],canonical[0])>2,'start rendered on matched path');
assert.equal(globalThis.LapanRoadRestrictions.blocked(display),false);
assert.ok(math.displayFor(partial),'partial geometry passes client validation');
assert.match(alignmentLabel(partial),/manual road correction protected/);
const rawProgress=math.routeProgress(canonical,partial.legs,partial),covered=rawProgress.update(canonical[0],5);
assert.deepEqual(rawProgress.position(covered),canonical[0]);
assert.deepEqual(rawProgress.displayPosition(covered),display[0]);
assert.equal(partial.legs[0].steps[1].maneuver.modifier,'right');
assert.equal(partial.legs[0].steps[2].maneuver.exit,2);
console.log('PASS: actual local-correction fixture, independently matched prefix, exact protected road geometry, unchanged turn guidance and client display');
