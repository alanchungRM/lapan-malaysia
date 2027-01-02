import assert from 'node:assert/strict';
import '../web/road-restrictions.js';
import {readFile} from 'node:fs/promises';

const restrictions=globalThis.LapanRoadRestrictions;
const south=[101.450868,2.9745],westTurn=[101.450868,2.974678];
const north=[101.450797,2.975061],eastTurn=[101.450799,2.974787];
const crossing=[south,north];
const left=[south,westTurn,[101.450454,2.974678],[101.446717,2.974665]];
const returning=[[101.446719,2.974771],[101.450452,2.974778],eastTurn,north];
assert.equal(restrictions.blocked(crossing),true,'block northbound straight crossing at the signal');
assert.equal(restrictions.blocked(crossing.slice().reverse()),false,'the prior northbound gate does not match the reverse geometry on the opposite carriageway');
const rightFromSouth=[south,[101.45078,2.97473],[101.45087,2.97480],[101.45135,2.97480]];
assert.equal(restrictions.blocked(rightFromSouth),false,'right turn from the same approach stays available');
assert.equal(restrictions.blocked([south,[101.45078,2.97473],[101.45078,2.97478],[101.45078,2.97495],north]),true,'block a sampled northbound provider crossing');
assert.equal(restrictions.blocked([south,[101.45078,2.97473],[101.45052,2.9748],[101.45052,2.97492],north]),false,'routes outside the junction stay available');
const uTurnEntry=[101.450805,2.97466],uTurnExit=[101.450925,2.97475];
const uTurn=[ [101.450805,2.97440],uTurnEntry,
 [101.450807,2.97479],[101.450850,2.974864],[101.450896,2.97486],
 uTurnExit,[101.450925,2.97439] ];
assert.equal(restrictions.blocked(uTurn),false,'tight northbound U-turn stays available');
const eastbound=[[101.4499,2.97478],[101.45078,2.97478],[101.45097,2.97480],[101.4524,2.97480]];
assert.equal(restrictions.blocked(eastbound),false,'eastbound through traffic stays available');
const rightTurn=[[101.45045,2.974778],[101.45090,2.974735],[101.450965,2.974461]];
assert.equal(restrictions.blocked(rightTurn),false,'right turn is accepted at the signalised junction');
assert.equal(restrictions.blocked(left),false,'left turn stays available');
assert.equal(restrictions.blocked(returning),false,'eastbound return and turn stay available');
// The separate southbound lane is left-only, per the owner report.
const southboundEntry=[101.4508626,2.9749587];
const southboundStraight=[[101.450868,2.9761577],southboundEntry,[101.4508653,2.9748434],
 [101.4508733,2.9747951],[101.450884,2.974728],[101.4508975,2.9746395],[101.4509431,2.9742748]];
const southboundLeft=[[101.4508668,2.9759002],southboundEntry,[101.4508975,2.9748836],[101.4509699,2.9747951],[101.4529996,2.9748225]];
const southboundRight=[southboundStraight[0],southboundEntry,[101.45090,2.97480],[101.45087,2.97468],[101.45045,2.974678]];
const southboundUTurn=[southboundStraight[0],southboundEntry,[101.45090,2.97480],[101.450797,2.97479],[101.450797,2.975061]];
assert.equal(restrictions.blocked(southboundStraight),true,'reject actual TomTom southbound through route');
assert.equal(restrictions.blocked([southboundStraight[0],southboundStraight.at(-1)]),true,'reject sparse southbound through route');
assert.equal(restrictions.blocked(southboundRight),true,'reject southbound right');
assert.equal(restrictions.blocked(southboundUTurn),true,'reject southbound junction U-turn');
assert.equal(restrictions.blocked(southboundLeft),false,'allow actual TomTom left');
assert.equal(restrictions.blocked([[101.4509052,2.9753],[101.4509052,2.9749232],[101.450925,2.9748792],[101.4510691,2.974793],[101.4524716,2.9748081]]),false,'allow mapped left slip lane');
assert.equal(restrictions.blocked([[101.45085,2.974945],...southboundStraight.slice(2)]),true,'reroute starting just before the signal cannot go straight');
assert.equal(restrictions.blocked([...southboundLeft,[101.45299,2.97467],[101.45121,2.97468],[101.450964,2.97467],[101.450965,2.97446]]),false,'legal left followed by other-arm return is permitted');
// East access: the reported TomTom route crosses the median to turn right.
const eastAccess=[101.45543,2.9756];
const invalidRight=[eastAccess,[101.45545,2.97482],[101.45545,2.97478],[101.45546,2.97467],[101.455,2.97467]];
const mappedLeft=[eastAccess,[101.4554089,2.9749662],[101.4554311,2.9749039],[101.4555095,2.9748229],[101.455576,2.974786],[101.4571331,2.9747818]];
const mappedEntry=[[101.4552831,2.9747897],[101.4553657,2.9748649],[101.4554089,2.9749662],eastAccess];
assert.equal(restrictions.blocked(invalidRight),true,'reject the reported right turn across the east access median');
assert.equal(restrictions.blocked(mappedLeft),false,'keep the mapped left exit available');
assert.equal(restrictions.blocked(mappedEntry),false,'keep the mapped entrance available');
assert.equal(restrictions.blocked([[101.4551,2.9746667],[101.4557,2.9746667]]),false,'keep through traffic on the opposite carriageway available');
// Owner-reported westbound shortcut at Bayu Impian 28E / Bayu Impian 30.
 // Reproduced TomTom geometry, with the mapped OSM legal lanes as controls.
 const falseBayuTurn=[[101.4463592,2.9746369],[101.4459944,2.9745296],
 [101.4457718,2.9744303],[101.4457288,2.9744115],[101.4456967,2.9744035],
 [101.4456591,2.9744357],[101.4456457,2.9744706],[101.4456457,2.9745027],
 [101.4456806,2.9745296],[101.4457262,2.9745483],[101.4450797,2.9755569]];
 const bayuStraight=[[101.4467169,2.9746648],[101.4464732,2.9746394],
 [101.4460433,2.9745296],[101.4458381,2.9744499],[101.4457201,2.9743809],
 [101.4453597,2.9741316],[101.443162,2.9726759],[101.4430326,2.972533]];
 const bayuOpposite=[[101.4431077,2.9727683],[101.4452767,2.9742145],
 [101.4456732,2.9744767],[101.4457944,2.9745467],[101.4458632,2.9745785],
 [101.4460147,2.974632],[101.4467188,2.9747713]];
 const bayuLegalEntry=[...bayuOpposite.slice(0,3),[101.4457163,2.9746093],
 [101.4456333,2.9747405],[101.44534,2.9752037]];
 assert.equal(restrictions.blocked(falseBayuTurn),true,'reject the reproduced illegal westbound shortcut');
 assert.equal(restrictions.blocked([falseBayuTurn[0],falseBayuTurn[2],falseBayuTurn.at(-1)]),true,'reject sparsely sampled westbound shortcut');
 for(const coords of [bayuStraight,bayuOpposite,bayuLegalEntry]){
  assert.equal(restrictions.blocked(coords),false,'keep mapped through lanes and eastbound residential access available');
 }
const closedWest=[[101.44859,2.9747767],[101.4487221,2.9748363],[101.4487647,2.9749007],[101.4487607,2.9750375]];
const closedEast=[[101.448909,2.9747764],[101.448812,2.9748303],...closedWest.slice(-2)];
for(const access of [closedWest,closedEast]){
 assert.equal(restrictions.blocked(access),true,'do not enter the closed residential connector');
 assert.equal(restrictions.blocked(access.slice().reverse()),true,'do not exit via the closed connector');
 assert.equal(restrictions.blocked([access[0],access.at(-1)]),true,'catch a sparsely sampled provider turn');
}
for(const lat of [2.97467,2.97478,2.9750375]){
 assert.equal(restrictions.blocked([[101.4482,lat],[101.4491,lat]]),false,'keep parallel roads available');
}
const entry=restrictions.list()[0];
entry.name='changed';
assert.notEqual(restrictions.list()[0].name,entry.name,'inventory is read-only');

const source=await readFile('worker/routing.js','utf8');
const {planLiveRoute}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const makeRoute=coords=>({summary:{travelTimeInSeconds:60,lengthInMeters:500},legs:[{points:coords.map(([longitude,latitude])=>({longitude,latitude}))}],guidance:{instructions:[0,coords.length-1].map((i,j)=>({point:{longitude:coords[i][0],latitude:coords[i][1]},pointIndex:i,routeOffsetInMeters:j*500,travelTimeInSeconds:j*60,maneuver:j?'ARRIVE':'DEPART'}))}});
// When the upstream provider offers the prohibited shortcut and the legal
// main road, only the latter may be returned to any navigation client.
const {planLiveRoute:planBayuWest}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#bayu-west');
const baselineFetch=globalThis.fetch;
try{
 globalThis.fetch=async()=>Response.json({routes:[makeRoute(falseBayuTurn),makeRoute(bayuStraight)]});
 const response=await planBayuWest(new Request('https://test/api/route',{method:'POST',body:JSON.stringify({
  from:bayuStraight[0],to:bayuStraight.at(-1),alternatives:true,refresh:true
 })}),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).routes.map(r=>r.geometry.coordinates),[bayuStraight]);
}finally{globalThis.fetch=baselineFetch}
const {planLiveRoute:planDelimaSouth}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#delima-south');
try{
 let calls=0;
 globalThis.fetch=async(_url,options)=>{
  calls++;
  if(calls===1)return Response.json({routes:[makeRoute(southboundStraight)]});
  assert.deepEqual(JSON.parse(options.body).avoidAreas,restrictions.avoidAreas(false,true));
  return Response.json({routes:[makeRoute(southboundStraight),makeRoute(southboundLeft)]});
 };
 const response=await planDelimaSouth(new Request('https://test/api/route',{method:'POST',body:JSON.stringify({
  from:southboundStraight[0],to:southboundLeft.at(-1),alternatives:false,refresh:true
 })}),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 assert.equal(calls,2);
 assert.deepEqual((await response.json()).routes.map(r=>r.geometry.coordinates),[southboundLeft]);
}finally{globalThis.fetch=baselineFetch}
const oldFetch=globalThis.fetch;
let raw=[makeRoute(closedWest)];
globalThis.fetch=async(url,options)=>{
 assert.equal(options.method,'POST');
 assert.deepEqual(JSON.parse(options.body).avoidAreas,restrictions.avoidAreas());
 return Response.json({routes:raw});
};
const req=n=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:[south[0],south[1]-n*.00001],to:north,alternatives:true})});
try{
 let response=await planLiveRoute(req(0),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,422);
 assert.equal((await response.json()).allowBasic,false,'TomTom cannot return a route through the closed residential entrance');
 // Join the legal approaches via the west side of the intersection.
 const detour=[...left,[101.445,2.97468],[101.445,2.9748],...returning];
 raw=[makeRoute(invalidRight),makeRoute(detour)];
 response=await planLiveRoute(req(1),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 const result=await response.json();
 assert.equal(result.routes.length,1);
 assert.deepEqual(result.routes[0].geometry.coordinates,detour);

 const otherDetour=[...left,[101.444,2.97468],[101.444,2.9748],...returning];
 const requests=[];
 globalThis.fetch=async(url,options)=>{
  const params=new URL(url).searchParams;
  requests.push([options.method,params.get('maxAlternatives')]);
  assert.equal(params.get('routeType'),'fastest');
  assert.equal(params.get('traffic'),'true');
  if(options.method==='POST'){
   assert.deepEqual(JSON.parse(options.body).avoidAreas,restrictions.avoidAreas());
   return Response.json({routes:[makeRoute(detour)]});
  }
  return Response.json({routes:[
   makeRoute(detour),
   makeRoute(invalidRight),
   {...makeRoute(otherDetour),sections:[{simpleCategory:'ROAD_CLOSURE'}]},
   makeRoute(otherDetour),
  ]});
 };
 response=await planLiveRoute(req(2),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 assert.deepEqual(requests,[['POST','2'],['GET','5']]);
 assert.deepEqual((await response.json()).routes.map(route=>route.geometry.coordinates),[detour,otherDetour],
  'keep the original route and add only distinct alternatives that pass the original divider and closure checks');
 globalThis.fetch=async(_url,options)=>{
  if(options.method==='GET')throw Error('extra search failed');
  return Response.json({routes:[makeRoute(detour)]});
 };
 response=await planLiveRoute(req(3),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200,'keep the primary route when the extra search fails');
 assert.equal((await response.json()).routes.length,1);
 const afterLimit=[];
 globalThis.fetch=async(_url,options)=>{
  afterLimit.push(options.method);
  if(options.method==='GET')return new Response('',{status:429,headers:{'Retry-After':'60'}});
  return Response.json({routes:[makeRoute(detour)]});
 };
 response=await planLiveRoute(req(4),{TOMTOM_API_KEY:'test'});
 assert.equal((await response.json()).source,'TomTom');
 response=await planLiveRoute(req(5),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200,'an optional request limit cannot block a new primary TomTom request');
 assert.equal((await response.json()).source,'TomTom');
 assert.deepEqual(afterLimit,['POST','GET','POST'],'only the optional search goes into cooldown');
 for(const rejectPrimary of [false,true]){
  const recoveryCalls=[];
  globalThis.fetch=async(_url,options)=>{
   recoveryCalls.push(options.method);
   if(options.method==='POST')return rejectPrimary?new Response('',{status:422}):
    Response.json({routes:[makeRoute(invalidRight)]});
   return Response.json({routes:[makeRoute(invalidRight),makeRoute(detour)]});
  };
  response=await planLiveRoute(req(rejectPrimary?7:6),{TOMTOM_API_KEY:'test'});
  assert.equal(response.status,200,'recover a legal TomTom route before falling back');
  const recovered=await response.json();
  assert.equal(recovered.source,'TomTom');
  assert.ok(Number.isFinite(Date.parse(recovered.checkedAt)));
  assert.deepEqual(recovered.routes.map(route=>route.geometry.coordinates),[detour]);
  assert.deepEqual(recoveryCalls,['POST','GET']);
 }
 const methods=[];
 globalThis.fetch=async(url,options)=>{
  methods.push(options.method);
  assert.equal(new URL(url).searchParams.get('avoid'),'tollRoads');
  if(options.method==='POST')assert.deepEqual(JSON.parse(options.body).avoidAreas,restrictions.avoidAreas());
  return Response.json({routes:options.method==='GET'?[makeRoute(invalidRight)]:[makeRoute(detour)]});
 };
 const avoid=()=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:south,to:north,alternatives:true,avoidTolls:true})});
 response=await planLiveRoute(avoid(),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).routes[0].geometry.coordinates,detour);
 assert.deepEqual(methods,['GET','POST'],'only a candidate blocked by the divider needs a second request');
 globalThis.fetch=async()=>Response.json({routes:[makeRoute(invalidRight),makeRoute(mappedLeft)]});
 const eastRequest=new Request('https://test/api/route',{method:'POST',body:JSON.stringify({from:eastAccess,to:mappedLeft.at(-1),alternatives:true})});
 response=await planLiveRoute(eastRequest,{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).routes.map(route=>route.geometry.coordinates),[mappedLeft]);
 // Run these checks with their own provider request budget.
 const {planLiveRoute:planJunctionMovement}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#junction-movements');
 // Verify each permitted movement at the traffic light.
 for(const [label,coords] of [
  ['southbound straight',crossing.slice().reverse()],
  ['northbound left',left],['northbound right',rightFromSouth],['northbound U-turn',uTurn],
  ['eastbound left',returning],['eastbound straight',eastbound],['eastbound right',rightTurn]
 ]){
  globalThis.fetch=async()=>Response.json({routes:[makeRoute(coords)]});
  const movement=new Request('https://test/api/route',{method:'POST',body:JSON.stringify({
   from:coords[0],to:coords.at(-1),alternatives:false,refresh:true
  })});
  response=await planJunctionMovement(movement,{TOMTOM_API_KEY:'test'});
  assert.equal(response.status,200,label);
  assert.deepEqual((await response.json()).routes[0].geometry.coordinates,coords,label);
 }
 const detourAttempts=[];
 globalThis.fetch=async(_url,options)=>{
  detourAttempts.push(JSON.parse(options.body).avoidAreas.rectangles.length);
  return Response.json({routes:[makeRoute(detourAttempts.length===1?crossing:detour)]});
 };
 const reroute=new Request('https://test/api/route',{method:'POST',body:JSON.stringify({
  from:south,to:north,purpose:'rerouting',alternatives:false,refresh:true
 })});
 response=await planJunctionMovement(reroute,{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 assert.deepEqual(detourAttempts,[restrictions.avoidAreas().rectangles.length,restrictions.avoidAreas(true).rectangles.length],'retry when the only route crosses northbound');
 assert.deepEqual((await response.json()).routes[0].geometry.coordinates,detour);
}finally{globalThis.fetch=oldFetch}
console.log('PASS: blocked divider, legal turn lanes, provider avoidance and safe alternative selection');

await import('../web/routing.js');
const step=(coordinates,type,modifier,name)=>({
 name, geometry:{type:'LineString',coordinates},
 maneuver:{location:coordinates[0],type,modifier}, instruction:'Keep right'
});
const approach=step(uTurn.slice(0,2),'depart','straight','Persiaran Delima 3');
const testRoutes=[
 [approach,step(uTurn.slice(1),'fork','right','Persiaran Bayu Impian 2')],
 [approach,step(uTurn.slice(1,-1),'turn','right','Persiaran Bayu Impian 2'),
  step(uTurn.slice(-2),'turn','slight left','Persiaran Delima')],
 [approach,step([uTurnEntry,[101.45085,2.97479],[101.45135,2.9748]],'turn','right','Persiaran Bayu Impian 2')],
 [approach,step([uTurnEntry,[101.45055,2.97467],[101.45020,2.97467]],'turn','left','Persiaran Bayu Impian 2')]
].map(steps=>({legs:[{steps}]}));
try{
 for(const source of ['TomTom','Valhalla']){
  globalThis.fetch=async()=>Response.json(structuredClone({code:'Ok',source,routes:testRoutes}));
  const result=await globalThis.LapanRouting.request(uTurn[0],uTurn.at(-1),true,undefined,false,'rerouting');
  const steps=result.routes.map(route=>route.legs[0].steps[1]);
  assert.deepEqual(steps.map(step=>step.maneuver.modifier),['uturn','uturn','right','left']);
  assert.equal(steps[0].instruction,'');
  assert.deepEqual(steps[0].geometry,testRoutes[0].legs[0].steps[1].geometry);
 }
}finally{globalThis.fetch=oldFetch}
console.log('PASS: junction U-turn guidance for both providers, including split geometry, with existing turn guidance preserved');

const wrongDelimaLane=[[101.45081,2.97430],[101.45079,2.97463],[101.45078,2.97473],
 [101.45078,2.97478],[101.45087,2.97480],[101.45088,2.97473],[101.45090,2.97464],
 [101.45109,2.97463],[101.45336,2.97466],[101.45546,2.97467],[101.45682,2.97467],
 [101.45713,2.97472],[101.45714,2.97474],[101.45715,2.97477],[101.45717,2.97479],
 [101.45729,2.97480],[101.45811,2.97477]];
const wrongLaneRoute=makeRoute(wrongDelimaLane);
const laneInstruction=(pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds)=>({
 pointIndex,point:wrongLaneRoute.legs[0].points[pointIndex],maneuver,routeOffsetInMeters,travelTimeInSeconds
});
wrongLaneRoute.guidance.instructions.splice(1,0,laneInstruction(1,'TURN_RIGHT',40,8),
 {...laneInstruction(11,'ROUNDABOUT',400,46),roundaboutExitNumber:2});
const laneRequest=()=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({
 from:wrongDelimaLane[0],to:wrongDelimaLane.at(-1),alternatives:false,purpose:'rerouting',refresh:true
})});
try{
 globalThis.fetch=async()=>Response.json({routes:[wrongLaneRoute]});
 const result=await planLiveRoute(laneRequest(),{TOMTOM_API_KEY:'test'});
 assert.equal(result.status,200);
 const [route]=(await result.json()).routes;
 const eastbound=route.geometry.coordinates.filter(([lon])=>lon>=101.451&&lon<=101.45713);
 assert.ok(eastbound.length>=4&&eastbound.every(([,lat])=>lat>2.97477));
 const steps=route.legs[0].steps;
 assert.equal(steps[1].name,'Persiaran Delima');
 assert.equal(steps[1].maneuver.modifier,'right');
 assert.deepEqual(steps[2].maneuver.location,[101.4571331,2.9747818]);
 assert.equal(steps[2].maneuver.exit,2);
 assert.deepEqual(route.geometry.coordinates.at(-1),wrongDelimaLane.at(-1));
}finally{globalThis.fetch=oldFetch}
console.log('PASS: TomTom right turn joins the eastbound lane and preserves the roundabout exit');

const shortcutRoad=[[101.44104,2.97532],[101.44152,2.97472],[101.44171,2.97485],
 [101.4444,2.97659],[101.44508,2.97556],[101.44573,2.97455],
 [101.44617,2.97473],[101.45065,2.97478],[101.45095,2.97310]];
const shortcutRoute=makeRoute(shortcutRoad);
shortcutRoute.summary={lengthInMeters:1300,travelTimeInSeconds:140};
shortcutRoute.guidance.instructions=[
 [0,'DEPART',0,0],[1,'TURN_LEFT',100,10],[3,'TURN_RIGHT',483,57],
 [5,'TURN_LEFT',753,100],[7,'TURN_RIGHT',1300,138],[8,'ARRIVE',1300,140]
].map(([pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds])=>({
 pointIndex,maneuver,routeOffsetInMeters,travelTimeInSeconds,point:shortcutRoute.legs[0].points[pointIndex]
}));
const bayuPlan=to=>new Request('https://test/api/route',{method:'POST',body:JSON.stringify({
 from:shortcutRoad[0],to,alternatives:false,purpose:'rerouting',refresh:true
})});
try{
 globalThis.fetch=async()=>Response.json({routes:[shortcutRoute]});
 const response=await planLiveRoute(bayuPlan(shortcutRoad.at(-1)),{TOMTOM_API_KEY:'test'});
 assert.equal(response.status,200);
 const [route]=(await response.json()).routes;
 assert.equal(route.bayuRoundabout,true);
 assert.deepEqual(route.legs[0].steps[1].maneuver,{type:'roundabout',modifier:'straight',location:[101.4427291,2.9727523],exit:1});
 assert.ok(route.geometry.coordinates.some(([x,y])=>x===101.4429344&&y===2.9727164));
 assert.ok(!route.geometry.coordinates.some(([x])=>x===101.44171));
 assert.deepEqual(route.geometry.coordinates.slice(-3),shortcutRoad.slice(-3));
 assert.equal(route.legs[0].steps.reduce((sum,step)=>sum+step.distance,0),route.distance);
 const local=await planLiveRoute(bayuPlan([101.44171,2.97485]),{TOMTOM_API_KEY:'test'});
 assert.deepEqual((await local.json()).routes[0].geometry.coordinates,shortcutRoad);
}finally{globalThis.fetch=oldFetch}
console.log('PASS: the TomTom correction goes straight to the marked roundabout and preserves local access');
