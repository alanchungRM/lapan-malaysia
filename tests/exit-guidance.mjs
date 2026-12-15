import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import '../web/road-restrictions.js';
const require=createRequire(import.meta.url),D=require('../web/directions.js');
const src=await readFile('worker/routing.js','utf8');
const {normalizeLiveRoute}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {normalizeLiveRoute};').toString('base64'));
const point=([x,y])=>({longitude:101.65+x/(111320*Math.cos(3.1*Math.PI/180)),latitude:3.1+y/111320});
const approach=[[0,-130],[0,-75],[0,-45],[0,-20],[0,0]];
const left=[[-2,20],[-9,40],[-30,70],[-65,95],[-110,95],[-145,50]];
const tangent=[[0,20],[-9,40],[-35,70],[-65,95],[-110,95],[-145,50]];
const right=left.map(([x,y])=>[-x,y]);
const straight=[[0,20],[0,45],[0,80],[0,100],[0,140],[0,180]];
function fixture({branch=left,approachPoints=approach,code='TAKE_EXIT',details={},nextIndex=9,previousIndex=0}={}){
 const coords=[...approachPoints,...branch],points=coords.map(point);
 const offsets=coords.map((v,i)=>coords.slice(0,i+1).reduce((d,p,j,a)=>j?d+Math.hypot(p[0]-a[j-1][0],p[1]-a[j-1][1]):d,0));
 const distance=offsets.at(-1),duration=120;
 const step=(pointIndex,maneuver,extra={})=>({pointIndex,point:points[pointIndex],maneuver,routeOffsetInMeters:offsets[pointIndex],travelTimeInSeconds:offsets[pointIndex]/distance*duration,...extra});
 const instructions=[step(0,'DEPART'),...(previousIndex?[step(previousIndex,'TURN_LEFT')]:[]),step(4,code,{message:'Take the exit',roadNumbers:['3218'],signpostText:'Padang Kriket',...details}),step(nextIndex,'TURN_RIGHT'),step(points.length-1,'ARRIVE')];
 const route=normalizeLiveRoute({summary:{lengthInMeters:distance,travelTimeInSeconds:duration},legs:[{points}],guidance:{instructions}},'test');
 assert.deepEqual(route.geometry.coordinates,points.map(p=>[p.longitude,p.latitude]));
 assert.equal(route.distance,distance);assert.equal(route.duration,duration);
 assert.equal(route.legs[0].steps.at(-2).maneuver.modifier,'right');
 return route.legs[0].steps[previousIndex?2:1];
}
function check(step,side){
 assert.equal(step.maneuver.type,'off ramp');
 assert.equal(step.maneuver.modifier,side);
 assert.equal(D.iconName(step),side==='unknown'?'exit':'fork-'+side);
 assert.equal(D.compact(step).action,side==='unknown'?'Exit':'Exit '+side);
 const voice=side==='unknown'?'Take the exit':'Take the exit on the '+side;
 assert.equal(D.speech(step,{includeRoadNumbers:false}),voice);
 assert.ok(!D.format(step).includes('straight')&&!D.format(step).includes('unknown'));
 for(const [pack,locale] of [['heart','en'],['yasmin','ms']]){
  const select=require('../web/voice-pack.js').createClipSelector(require('../web/voice-pack-'+pack+'.json'),locale);
  assert.ok(select(D.prompt(step,90,{includeRoadNumbers:false})).includes(voice+'.'));
 }
}
const padang=fixture({details:{turnAngleInDecimalDegrees:-10}});
check(padang,'left');
assert.equal(padang.ref,'3218');assert.equal(padang.destinations,'Padang Kriket');
assert.equal(D.prompt(padang,378,{includeRoadNumbers:false}),'In 400 metres, take the exit on the left.');
const puteri=fixture({details:{message:'Take exit 503',exitNumber:503,signpostText:'Bandar Puteri',turnAngleInDecimalDegrees:0}});
check(puteri,'left');
assert.equal(puteri.exits,'503');assert.equal(puteri.destinations,'Bandar Puteri');
assert.equal(D.prompt(puteri,90,{includeRoadNumbers:false}),'In 90 metres, take the exit on the left.');
check(fixture({branch:right,details:{turnAngleInDecimalDegrees:8}}),'right');
check(fixture({branch:right,code:'MOTORWAY_EXIT_LEFT'}),'left');
check(fixture({code:'MOTORWAY_EXIT_RIGHT'}),'right');
check(fixture({details:{message:'Take the exit on the left'}}),'left');
check(fixture({branch:right,details:{message:'Take exit 503 on the right'}}),'right');
check(fixture({branch:right}),'right');
check(fixture({branch:tangent}),'left');
check(fixture({branch:straight}),'unknown');
check(fixture({branch:straight,details:{message:'Take the exit toward Right Bank'}}),'unknown');
check(fixture({branch:straight,details:{message:'Take the left exit',turnAngleInDecimalDegrees:20}}),'unknown');
check(fixture({previousIndex:3}),'unknown');
check(fixture({nextIndex:5}),'unknown');
check(fixture({approachPoints:[[-100,-60],[-50,-50],[-35,-30],[0,-20],[0,0]]}),'unknown');
assert.notEqual(D.ICONS.exit,D.ICONS.straight);
console.log('PASS: generic highway exits (Padang Kriket and Exit 503-style fixtures), signed left/right angle, explicit exit codes, validated local geometry, neutral ambiguous exits, distance/road signs/next instruction, both voice packs and unchanged route/ETA');
