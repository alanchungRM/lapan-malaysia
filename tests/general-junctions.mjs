import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import '../web/road-restrictions.js';
const require=createRequire(import.meta.url);
const source=(await readFile('worker/routing.js','utf8'))+'\n'+(await readFile('worker/valhalla.js','utf8'))+'\n'+(await readFile('worker/junctions.js','utf8'))+'\nexport {junctionCandidate,junctionAlternative,junctionVerify,junctionSplice,enhanceGeneralJunction,hybridMeasures,protectedCorrectionRanges};';
const {junctionCandidate,junctionAlternative,junctionVerify,junctionSplice,hybridMeasures,protectedCorrectionRanges,planLiveRoute}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
// Synthetic geometry only: main-road junction with a directed curved left turn.
const coords=[[101.6,3.1],[101.6003,3.1],[101.601,3.1],[101.6015,3.1],[101.602,3.1],[101.602,3.1003],[101.602,3.10065],[101.602,3.101],[101.602,3.102]];
const signal=[coords[4]],offsets=hybridMeasures(coords),points=coords.map(([longitude,latitude])=>({longitude,latitude}));
const route={legs:[{points}],summary:{lengthInMeters:Math.round(offsets.at(-1)),travelTimeInSeconds:100,trafficDelayInSeconds:20},guidance:{instructions:[[0,'DEPART','Jalan Approach'],[4,'TURN_LEFT','Jalan Exit'],[8,'ARRIVE','Jalan Exit']].map(([i,maneuver,street])=>({pointIndex:i,point:points[i],maneuver,street,routeOffsetInMeters:Math.round(offsets[i]),travelTimeInSeconds:Math.round(offsets[i]/offsets.at(-1)*100)}))},sections:[{sectionType:'TRAFFIC',simpleCategory:'JAM',magnitudeOfDelay:3,startPointIndex:0,endPointIndex:8}]};
const candidate=junctionCandidate(route,[],signal);
assert.ok(candidate);
const shape=[candidate.entry.point,[101.60095,3.1],[101.6013,3.10006],[101.6016,3.1002],[101.60185,3.10045],[101.602,3.1006],candidate.exit.point];
function encode(coords){let last=[0,0],out='';for(const [lon,lat]of coords){const next=[Math.round(lat*1e6),Math.round(lon*1e6)];for(let i=0;i<2;i++){const delta=next[i]-last[i];let v=delta<0?~(delta<<1):delta<<1;while(v>=32){out+=String.fromCharCode((32|(v&31))+63);v>>=5}out+=String.fromCharCode(v+63)}last=next}return out}
const trip={status:0,units:'kilometers',summary:{has_toll:false,has_ferry:false,has_time_restrictions:false},legs:[{shape:encode(shape),maneuvers:[{type:1,begin_shape_index:0,end_shape_index:1,street_names:['Jalan Approach']},{type:15,begin_shape_index:1,end_shape_index:6,street_names:['Jalan Exit']},{type:4,begin_shape_index:6,end_shape_index:6}].map(m=>({...m,travel_mode:'drive',travel_type:'car'}))}]};
const edge=(way_id,use,begin_shape_index,end_shape_index,names)=>({way_id,use,begin_shape_index,end_shape_index,names,road_class:'secondary',traversability:'forward',travel_mode:'drive',vehicle_type:'car',drive_on_right:false,toll:false,unpaved:false,roundabout:false,internal_intersection:false});
const trace={shape:encode(shape),edges:[edge(1001,'road',0,1,['Jalan Approach']),edge(1002,'turn_channel',1,5,[]),edge(1003,'road',5,6,['Jalan Exit'])]};
const alternative=junctionAlternative(candidate,trip);
assert.ok(alternative,'accept short, connected left turn');
const proof=junctionVerify(candidate,alternative,trace);
assert.deepEqual(proof,{wayIds:[1002]});
const fixed=junctionSplice(route,candidate,alternative,proof);
assert.notEqual(fixed,route);assert.equal(fixed.summary.travelTimeInSeconds,100);
assert.ok(fixed.summary.lengthInMeters<route.summary.lengthInMeters);
assert.ok(fixed.guidance.instructions[1].routeOffsetInMeters<route.guidance.instructions[1].routeOffsetInMeters-50);
assert.deepEqual(fixed.generalJunction.wayIds,[1002]);
assert.ok(!fixed.legs[0].points.some(p=>p.longitude===coords[4][0]&&p.latitude===coords[4][1]));
const ranges=protectedCorrectionRanges(route,fixed);
assert.equal(ranges.length,1);
assert.ok(fixed.sections.every(s=>s.endPointIndex<=ranges[0].start||s.startPointIndex>=ranges[0].end));
assert.equal(junctionCandidate(route,[],[]),null,'no nearby signal');
assert.equal(junctionCandidate(route,[{start:2,end:5}],signal),null,'existing correction protected');
for(const modify of [r=>{r.guidance.instructions[1].maneuver='TURN_RIGHT'},r=>{r.guidance.instructions[0].street=''},r=>{r.sections.push({sectionType:'TOLL',startPointIndex:2,endPointIndex:5})},r=>{r.sections.push({sectionType:'TRAFFIC',simpleCategory:'ROAD_CLOSURE',startPointIndex:2,endPointIndex:5})}]){
 const r=structuredClone(route);modify(r);assert.equal(junctionCandidate(r,[],signal),null);
}
for(const modify of [t=>{t.summary.has_time_restrictions=true},t=>{t.summary.has_toll=true},t=>{t.legs[0].maneuvers[1].type=10},t=>{t.legs[0].maneuvers[1].street_names=['Wrong road']},t=>{t.legs[0].shape=encode(shape.slice().reverse())},t=>{t.legs[0].shape=encode(candidate.window)}]){
 const t=structuredClone(trip);modify(t);assert.equal(junctionAlternative(candidate,t),null);
}
for(const modify of [t=>{t.edges[1].use='road'},t=>{t.edges[1].traversability='both'},t=>{t.edges[1].road_class='residential'},t=>{t.edges[1].toll=true},t=>{t.edges[1].unpaved=true},t=>{t.edges[1].internal_intersection=true},t=>{t.edges[1].drive_on_right=true},t=>{t.edges[2].names=['Wrong road']},t=>{t.shape=encode(shape.map(([x,y])=>[x+.0001,y]))}]){
 const t=structuredClone(trace);modify(t);assert.equal(junctionVerify(candidate,alternative,t),null);
}
const {junctionTrafficSections}=require('../web/eta.js');
const traffic=[{severity:'heavy',geometry:{type:'LineString',coordinates:coords}}];
const filtered=junctionTrafficSections(traffic,fixed.generalJunction,coords);
assert.equal(filtered.unverified,true);
assert.ok(filtered.sections.every(s=>s.geometry.coordinates.every(p=>p[0]<fixed.generalJunction.bounds.west||p[1]>fixed.generalJunction.bounds.north)));
assert.equal(junctionTrafficSections(traffic,fixed.generalJunction,coords.slice(-2)).unverified,false);
assert.match(require('../web/routing.js').label({provider:'TomTom',generalJunction:fixed.generalJunction}),/Verified slip-road correction/);
console.log('PASS: eligible synthetic junction, directed turn channel, more accurate turn cue, protected geometry, traffic exclusions and conservative rejection guards');
// Integration: require two Valhalla responses, keep the corrected turn even
// when subsequent display alignment is busy or unavailable.
globalThis.assets={'/signals.json':{body:JSON.stringify({points:signal})}};
const env={TOMTOM_API_KEY:'fixture',TOMTOM_GEOMETRY_MODE:'hybrid',LAPAN_ENVIRONMENT:'production'};
const req=(v='car')=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:coords[0],to:coords.at(-1),alternatives:false,vehicle:v})});
const calls=[];
globalThis.fetch=async(url,options)=>{
 const u=new URL(url);
 if(u.hostname==='api.tomtom.com')return Response.json({routes:[route]});
 assert.equal(options.headers['X-Client-Id'],'lapan-navigation');calls.push(u.pathname);
 if(u.pathname==='/route')return Response.json({trip});
 if(u.pathname==='/trace_attributes'){assert.equal(JSON.parse(options.body).filters.action,'include');return Response.json(trace)}
 return Response.json({error:'offline'},{status:503});
};
const staged=await (await planLiveRoute(req(),env)).json();
assert.ok(staged.routes,JSON.stringify(staged));
assert.equal(staged.routes[0].junctionCheck,'applied');
assert.deepEqual(staged.routes[0].generalJunction.wayIds,[1002]);
assert.equal(staged.routes[0].duration,100);
assert.equal(staged.routes[0].trafficDelay,null);
assert.ok(calls.length>=2&&calls.length<=3);
assert.deepEqual(calls.slice(0,2),['/route','/trace_attributes']);
const before=calls.length;
for(const [e,v] of [[{...env,LAPAN_ENVIRONMENT:'unrecognized'},'car'],[{...env,TOMTOM_GEOMETRY_MODE:'full'},'car'],[env,'motorcycle']]){
 const result=await (await planLiveRoute(req(v),e)).json();assert.equal(result.routes[0].generalJunction,undefined);
}
assert.equal(calls.length,before);
console.log('PASS: production hybrid primary Car only, verified correction survives fallback, unrecognized/full/motorcycle unchanged; at most three local requests');
