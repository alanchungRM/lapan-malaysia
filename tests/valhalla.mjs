import assert from 'node:assert/strict';
import '../web/road-restrictions.js';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';

const db = new DatabaseSync(':memory:');
db.exec(await readFile('drizzle/0006_routing_settings.sql','utf8'));
db.exec("INSERT INTO routing_settings VALUES (1,'HERE',7,'2026-11-12')");
db.exec(await readFile('drizzle/0010_valhalla_routing_settings.sql','utf8'));
assert.deepEqual({...db.prepare('SELECT * FROM routing_settings').get()},
  {id:1,provider:'HERE',revision:7,updated_at:'2026-11-12'});
db.exec("UPDATE routing_settings SET provider='Valhalla'");
assert.throws(() => db.exec("UPDATE routing_settings SET provider='Invalid'"));

const {default:worker} = await import('../dist/server/index.js');
const env = {LAPAN_ENVIRONMENT:'staging',DB:{prepare: sql => ({
  first:async () => sql.includes('routing_settings') ? {provider:'Valhalla',revision:8} : null,
})}};
const coordinates = [[101.5,3],[101.502,3.002],[101.503,3.004]];
function shape(points) {
  let encoded = '', last = [0,0];
  for (const [lon,lat] of points) {
    const next = [Math.round(lat*1e6),Math.round(lon*1e6)];
    for (let i=0;i<2;i++) {
      const delta = next[i]-last[i];
      let value = delta<0 ? -delta*2-1 : delta*2;
      while (value >= 32) {
        encoded += String.fromCharCode((value%32)+95);
        value = Math.floor(value/32);
      }
      encoded += String.fromCharCode(value+63);
    }
    last = next;
  }
  return encoded;
}
const trip = (vehicle,hasToll,points=coordinates) => ({
  status:0,units:'kilometers',summary:{time:60,length:0.6,has_toll:hasToll,has_ferry:false},
  legs:[{shape:shape(points),maneuvers:[
    {type:1,begin_shape_index:0,end_shape_index:1,length:0.3,time:30,travel_mode:'drive',travel_type:vehicle,toll:hasToll},
    {type:20,begin_shape_index:1,end_shape_index:2,length:0.3,time:30,travel_mode:'drive',travel_type:vehicle,
      sign:{exit_number_elements:[{text:'103B'}],exit_branch_elements:[{text:'E5'}],exit_toward_elements:[{text:'Klang'}]},lanes:[{directions:2},{directions:32,active:32}]},
    {type:4,begin_shape_index:2,end_shape_index:2,length:0,time:0,travel_mode:'drive',travel_type:vehicle},
  ]}],
});
const request = (path, body, vars=env) => worker.fetch(new Request('https://test.example'+path,body ? {
  method:'POST',headers:{'Content-Type':'application/json','X-Lapan-Junction-Preview':'1'},body:JSON.stringify(body),
} : undefined),vars);
const inputs = {from:coordinates[0],to:coordinates[2],alternatives:true};
const originalFetch = globalThis.fetch;
let calls = 0;
let mode = 'alternates';
const straight = [[101.45080,2.97450],[101.45080,2.97478],[101.45080,2.97510]];
const detour = [straight[0],[101.45040,2.97475],straight[2]];
const junctionAttempts = [];
const baseObstacleCount = globalThis.LapanRoadRestrictions.list().length;
globalThis.fetch = async (url, options) => {
  if(new URL(url).hostname==='api.tomtom.com'){
    const coords=[[101.45543,2.9756],[101.45546,2.97467],[101.455,2.97467]];
    const points=coords.map(([longitude,latitude])=>({longitude,latitude}));
    return Response.json({routes:[{
      summary:{travelTimeInSeconds:60,lengthInMeters:500},legs:[{points}],
      guidance:{instructions:[0,2].map((pointIndex,i)=>({pointIndex,point:points[pointIndex],routeOffsetInMeters:i*500,travelTimeInSeconds:i*60,maneuver:i?'ARRIVE':'DEPART'}))}
    }]});
  }
  calls++;
  assert.equal(url,'https://valhalla1.openstreetmap.de/route');
  assert.equal(options.method,'POST');
  assert.equal(options.redirect,'manual','Cloudflare-compatible without automatic redirects');
  assert.equal(options.headers['X-Client-Id'],'lapan-navigation');
  const {costing,costing_options,exclude_polygons,turn_lanes} = JSON.parse(options.body);
  assert.equal(turn_lanes,true);
  if (mode==='junction') {
    junctionAttempts.push(exclude_polygons.length);
    return Response.json({trip:trip('car',false,exclude_polygons.length===baseObstacleCount?straight:detour)});
  }
  if (mode==='redirect') return Response.redirect('https://other.example/route',307);
  const avoidTolls=costing_options[costing].use_tolls===0;
  assert.equal(costing_options[costing].exclude_tolls,avoidTolls?true:undefined,
    'only Avoid Tolls requests hard-exclude toll roads');
  if (costing==='motorcycle') assert.equal(avoidTolls,true);
  const vehicle = costing==='auto' ? 'car' : costing;
  return Response.json({
    trip:trip(vehicle,true),
    ...(mode==='alternates' ? {alternates:[{trip:trip(vehicle,false)}]} : {}),
  });
};
try {
  const config = await request('/api/routing-config');
  assert.equal((await config.json()).provider,'Valhalla');
  const production = await request('/api/routing-config',undefined,{...env,LAPAN_ENVIRONMENT:'production'});
  assert.equal((await production.json()).provider,'Valhalla');
  const automatic = await request('/api/route', {...inputs,refresh:true}, {LAPAN_ENVIRONMENT:'staging'});
  assert.equal(automatic.status,200);
  assert.equal((await automatic.json()).source,'Valhalla','TomTom unavailability falls back to Valhalla');
  const restricted=await request('/api/route',{...inputs,refresh:true},{LAPAN_ENVIRONMENT:'staging',TOMTOM_API_KEY:'test'});
  assert.equal(restricted.status,200);
  assert.equal((await restricted.json()).source,'Valhalla','a blocked TomTom crossing falls back to a validated route');
  calls=0;
  const normal = await request('/api/route',{...inputs,refresh:true});
  assert.equal(normal.status,200);
  const data = await normal.json();
  assert.deepEqual(data.routes[0].legs[0].steps[1].junction,{sign:'Klang',lanes:[{directions:['STRAIGHT'],recommended:[]},{directions:['SLIGHT_RIGHT'],recommended:['SLIGHT_RIGHT']}]});
  assert.equal(data.source,'Valhalla');
  assert.equal(data.routes.length,2);
  assert.deepEqual(data.routes[0].geometry.coordinates,coordinates);
  assert.equal(data.routes[0].legs[0].steps[1].exits,'103B');
  assert.equal(data.routes[0].legs[0].steps[1].ref,'E5');
  assert.equal(data.routes[0].trafficCheckedAt,null);
  assert.equal(data.routes[0].tollEstimate.amount,null);
  assert.equal((await request('/api/route',inputs)).status,200);
  assert.equal(calls,1,'a repeated plan reuses its response');

  const avoid = await request('/api/route',{...inputs,vehicle:'motorcycle',avoidTolls:true});
  assert.equal(avoid.status,200);
  const allowed = (await avoid.json()).routes;
  assert.equal(allowed.length,1);
  assert.equal(allowed[0].vehicle,'motorcycle');
  mode = 'toll-only';
  const denied = await request('/api/route',{...inputs,vehicle:'motorcycle',avoidTolls:true,refresh:true});
  assert.equal(denied.status,422);
  assert.equal((await denied.json()).allowBasic,false);
  assert.equal((await request('/api/traffic-eta',{})).status,503);
  assert.equal(calls,3,'Valhalla never requests a live traffic refresh');
  mode = 'alternates';
  const carAvoid = await request('/api/route',{...inputs,avoidTolls:true});
  assert.equal(carAvoid.status,200);
  assert.equal((await carAvoid.json()).routes.length,1);
  mode = 'redirect';
  const redirected = await request('/api/route',{...inputs,avoidTolls:true,refresh:true});
  assert.equal(redirected.status,502);
  assert.equal((await redirected.json()).allowBasic,false);
  assert.equal(calls,5,'Valhalla redirects are never followed');
  mode = 'junction';
  const junction = await request('/api/route',{from:straight[0],to:straight[2],alternatives:false,purpose:'rerouting'});
  assert.equal(junction.status,200);
  assert.deepEqual(junctionAttempts,[baseObstacleCount,baseObstacleCount+1]);
  assert.deepEqual((await junction.json()).routes[0].geometry.coordinates,detour);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('PASS: Valhalla staging dispatch, migration, geometry, navigation, cache, motorcycle, toll avoidance and no live traffic');
