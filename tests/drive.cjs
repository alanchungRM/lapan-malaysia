const assert=require('node:assert/strict'),math=require('../web/drive.js');
assert.equal(math.angle(359,1),361);assert.equal(math.angle(1,359),-1);
let n=math.nearest([101.05,3.00001],[[101,3],[101.1,3]]);assert.ok(n.distance<2);assert.ok(Math.abs(n.point[0]-101.05)<.000001);assert.ok(Math.abs(n.point[1]-3)<.000001);assert.ok(Math.abs(n.bearing-90)<.01);
n=math.nearest([101.2,3],[[101,3],[101.1,3]]);assert.equal(n.point[0],101.1);assert.ok(n.distance>10000);
assert.ok(math.distance([101,3],[101,3])===0);console.log('PASS: shortest heading rotation, road projection, segment clamping and stationary distance');
const loop=[[101,3],[101.001,3],[101.002,3],[101.002,3.001],[101,3.001],[101,3]];
const track=math.routeProgress(loop);
assert.equal(track.update([101,3],10),0,'do not skip ahead at a loop');
const passed=track.update([101.0007,3],10);
assert.deepEqual(track.remaining(passed),[[101.0007,3],...loop.slice(1)]);
assert.equal(track.update([101.0006,3],10),passed,'GPS jitter cannot undo progress');
assert.equal(track.update([101.001,3],80),passed,'weak GPS cannot advance progress');
assert.equal(track.update([101.002,3.01],10),passed,'off-route fixes do not advance progress');
const joined=math.routeProgress([[101,3],[101.01,3]]);
assert.deepEqual(joined.remaining(joined.update([101.005,3],10)),[[101.005,3],[101.01,3]],'first GPS fix can join an already-started route');
const detour=math.routeProgress([[101,3],[101.0005,3],[101.0005,3.004],[101.001,3.004],[101.001,3],[101.003,3]]);
detour.update([101,3],10);
const beforeDetour=detour.update([101.0004,3],10);
assert.equal(detour.update([101.001,2.998],10),beforeDetour,'keep progress off-route');
assert.equal(detour.update([101.0015,3],10),beforeDetour,'one distant rejoin fix cannot erase the route');
const rejoined=detour.update([101.0016,3],10);
assert.equal(detour.rejoined,true);
assert.deepEqual(detour.remaining(rejoined),[[101.0016,3],[101.003,3]],'rejoining farther ahead clips all passed sections');
assert.equal(detour.update([101.0015,3],10),rejoined,'backward jitter after rejoining keeps progress');
assert.equal(detour.rejoined,false);
const section=(coordinates,properties={})=>({type:'Feature',properties,geometry:{type:'LineString',coordinates}});
const traffic=track.traffic({features:[section(loop.slice(0,3)),section([[101.0003,3],...loop.slice(1,3)]),section(loop.slice(2,4)),
 section([[101.0004,3],[101.0006,3],[101.0008,3]],{routeSegment:0,routeFraction:.6,centerIndex:1,community:true})]});
const ahead=traffic(passed).features;
assert.deepEqual(ahead.slice(0,2).map(f=>f.geometry.coordinates),[[[101.0007,3],...loop.slice(1,3)],[[101.0007,3],...loop.slice(1,3)]]);
assert.deepEqual(ahead[2].geometry.coordinates,loop.slice(2,4),'traffic wholly ahead is preserved');
assert.equal(ahead[3].properties.community,true);
assert.ok(Math.abs(ahead[3].geometry.coordinates[0][0]-101.0007)<1e-9,'a community band is clipped at the vehicle');
assert.equal(traffic(1000).features.length,0,'passed traffic bands disappear');
const step=(coordinates,type='turn',modifier='left')=>({geometry:{coordinates},maneuver:{type,modifier}});
const roundaboutPoints=[[101,3],[101.002,3],[101.0022,3.0001],[101.0023,3.0003],[101.0023,3.001],[101.0023,3.003]];
const roundaboutRoute={geometry:{coordinates:roundaboutPoints},legs:[{steps:[
 step(roundaboutPoints.slice(0,2),'depart'),step(roundaboutPoints.slice(1,4),'roundabout'),
 step(roundaboutPoints.slice(3),'exit roundabout'),step(roundaboutPoints.slice(-1),'arrive')
]}]};
const roundaboutProgress=math.routeProgress(roundaboutPoints,roundaboutRoute.legs);
assert.equal(roundaboutProgress.nearManeuver(100),false);
assert.equal(roundaboutProgress.nearManeuver(145),true,'zoom within 90 metres on the approach');
assert.equal(roundaboutProgress.nearManeuver(270),true,'stay zoomed through the roundabout');
assert.equal(roundaboutProgress.nearManeuver(310),false,'return to normal zoom after the marked exit');
const combinedProgress=math.routeProgress(roundaboutPoints,[{steps:[
 step(roundaboutPoints.slice(0,2),'depart'),step(roundaboutPoints.slice(1),'roundabout'),step(roundaboutPoints.slice(-1),'arrive')
]}]);
assert.equal(combinedProgress.nearManeuver(270),true,'handle a single combined roundabout maneuver');
assert.equal(combinedProgress.nearManeuver(335),false,'a long outbound road does not prolong the zoom');
const nextRoundabout=math.routeProgress(roundaboutPoints,[{steps:[
 step(roundaboutPoints.slice(0,2),'depart'),step(roundaboutPoints.slice(1,4),'rotary'),
 step(roundaboutPoints.slice(3,4),'exit rotary'),step(roundaboutPoints.slice(4),'roundabout turn'),
 step(roundaboutPoints.slice(-1),'arrive')
]}]);
assert.equal(nextRoundabout.nearManeuver(310),true,'stay zoomed when the next roundabout is already close');
const turnPoints=[[101,3],[101.002,3],[101.002,3.002],[101.003,3.002],[101.003,3.001],[101.003,2.998]];
const turnRoute={geometry:{coordinates:turnPoints},legs:[{steps:[
 step(turnPoints.slice(0,2),'depart'),step(turnPoints.slice(1,3),'turn','left'),
 step(turnPoints.slice(2,4),'turn','uturn'),step(turnPoints.slice(3),'continue','straight'),
 step(turnPoints.slice(-1),'arrive')
]}]};
const turnProgress=math.routeProgress(turnPoints,turnRoute.legs);
assert.equal(turnProgress.nearManeuver(150),false,'keep normal zoom before the turn approach');
assert.equal(turnProgress.nearManeuver(165),true,'zoom on approach to a normal turn');
assert.equal(turnProgress.nearManeuver(240),true,'stay close as the car straightens on the new road');
assert.equal(turnProgress.nearManeuver(255),false,'restore zoom shortly after the turn');
assert.equal(turnProgress.nearManeuver(475),true,'give a U-turn room to finish');
assert.equal(turnProgress.nearManeuver(490),false,'restore zoom after the U-turn');
assert.equal(turnProgress.nearManeuver(550),false,'keep normal zoom for a straight instruction');
const junction=[101,3], approach=step([[101,2.999],junction],'depart');
const exit=step([junction,[100.9999,3],[100.999,3.0002]]);
const arrow=math.turnArrow(approach,exit,30);
const [shaft,head]=arrow.features.map(feature=>feature.geometry.coordinates);
assert.ok(shaft.length>4,'the shaft rounds corners with intermediate points');
assert.ok(!shaft.some(point=>math.distance(point,junction)<.1),'the sharp corner is replaced');
assert.ok(Math.min(...shaft.map(point=>math.distance(point,junction)))<3,'the rounded shaft stays close to the route');
function assertArrowJoin(arrow){
 const [shaft,head]=arrow.features.map(feature=>feature.geometry.coordinates);
 const [tip,left,right]=head[0];
 const base=left.map((value,axis)=>(value+right[axis])/2);
 assert.ok(math.distance(shaft.at(-1),base)<.01,'the shaft joins the centre of the triangular base');
 assert.ok(math.distance(shaft.at(-1),tip)>2,'the shaft stops well before the tip');
}
assertArrowJoin(arrow);
assertArrowJoin(math.turnArrow(approach,step([junction,[100.99992,3]]),30));
const doubleTurn=step([junction,[100.9999,3],[100.9999,2.9995]]);
assertArrowJoin(math.turnArrow(approach,doubleTurn,45));
assert.equal(head[0].length,4,'the triangle is a closed polygon');
assert.ok(Math.abs(math.distance(head[0][1],head[0][2])-14)<.01,'keep the original triangular head width');
assert.ok(head[0][0][0]<head[0][1][0]&&head[0][0][0]<head[0][2][0],'the arrowhead points along the exit');
assert.ok(math.distance(shaft[0],junction)<26,'leave room in front of the vehicle');
assert.equal(math.turnArrow(approach,exit,180),null);
assert.equal(math.turnArrow(approach,exit,3),null);
assert.equal(math.turnArrow(approach,step(exit.geometry.coordinates,'arrive'),30),null);
assert.equal(math.turnArrow(approach,step(exit.geometry.coordinates,'continue','straight'),30),null);
assert.equal(math.turnArrow(approach,step([[101,3.001],[101,3.002]]),30),null,'never bridge a gap in the route');
const overlapsArrow=require('../web/signals.js');
const screenArrow=[[{x:20,y:100},{x:20,y:50},{x:80,y:50}],[{x:72,y:44},{x:80,y:50},{x:72,y:56}]];
assert.equal(overlapsArrow({x:30,y:80},screenArrow),true,'clear a signal partially covering the shaft');
assert.equal(overlapsArrow({x:90,y:45},screenArrow),true,'clear a signal over the arrowhead');
assert.equal(overlapsArrow({x:60,y:85},screenArrow),false,'keep nearby signals visible');
assert.equal(overlapsArrow({x:30,y:80},[]),false,'restore signals when the arrow clears');
const triangle=[{x:0,y:0},{x:100,y:0},{x:50,y:100},{x:0,y:0}];
assert.equal(overlapsArrow({x:50,y:30},[triangle],triangle),true,'clear a signal inside the filled triangle');
const vm=require('node:vm'),fs=require('node:fs');
let now=0,raf=[],layers=[],eases=[],markerPos,markerRotation,markerAlignment,finishPoint,finishClass,finishRemoved=false,finishCount=0,mapOptions,resolution,styleLoaded=true,portrait=false;
const els={};
const el=id=>els[id]??={textContent:'',title:'',disabled:false,classList:{add(){},remove(){}},setAttribute(key,value){this[key]=value},addEventListener(){},clientWidth:390,clientHeight:800};
const events={},sources={},preferences=new Map();
const basemapBuildings={id:'basemap-buildings',type:'fill-extrusion',layout:{}};
const inactiveBuildings={id:'inactive-buildings',type:'fill-extrusion',layout:{visibility:'none'}};
let dragEnabled=true, pitchEnabled=false, projectedSlope=-.25;
class GL{
 constructor(options){
  mapOptions=options;
  this.dragPan={isEnabled:()=>dragEnabled,disable:()=>{dragEnabled=false},enable:()=>{dragEnabled=true}};
  this.touchPitch={isEnabled:()=>pitchEnabled,enable:()=>{pitchEnabled=true}};
 }
 on(name,fn){events[name]=fn}
 getStyle(){return {sources:{osm:{type:'vector'}},layers:[basemapBuildings,inactiveBuildings,...layers]}}
 getLayer(id){return layers.find(layer=>layer.id===id)}
 addLayer(layer){layers.push(layer)}
 removeLayer(id){layers=layers.filter(layer=>layer.id!==id)}
 setLayoutProperty(id,key,value){this.getStyle().layers.find(layer=>layer.id===id).layout[key]=value}
 setPaintProperty(id,key,value){this.getLayer(id).paint[key]=value}
 setPixelRatio(value){resolution=value}
 isStyleLoaded(){return styleLoaded}
 resize(){}
 getCanvas(){return el('canvas')}
 getContainer(){return el('map')}
 getSource(id){return sources[id]}
 addSource(id,{data}){sources[id]={data,setData(data){this.data=data}}}
 easeTo(options){eases.push(options);events.move?.()}
 project([lng,lat]){return {x:(lat-3)+(lng-101)*projectedSlope,y:101-lng}}
 stop(){}
 remove(){}
}
class Marker{
 constructor({element,rotationAlignment}){
  this.finish=element.className==='route-finish-flag'||element.className.includes('saved-destination-pin');
  if(this.finish){finishCount++;finishClass=element.className}
  else markerAlignment=rotationAlignment
 }
 setLngLat(p){if(this.finish)finishPoint=p;else markerPos=p;return this}
 remove(){if(this.finish)finishRemoved=true}
 setRotation(angle){if(!this.finish)markerRotation=angle;return this}
 addTo(){return this}
}
let trafficListener;
const trafficFeatures={type:'FeatureCollection',features:[]};
const ctx={
 LapanTrafficColors:{features:()=>trafficFeatures,subscribe:fn=>trafficListener=fn},
 document:{documentElement:{dataset:{skin:'classic'}},getElementById:el,createElement:()=>({setAttribute(){},append(){}}),body:{classList:{add(){},remove(){}}}},
 maplibregl:{Map:GL,Marker},localStorage:{getItem:key=>preferences.get(key),setItem:(key,value)=>preferences.set(key,value)},
 devicePixelRatio:3,addEventListener(){},matchMedia:query=>({get matches(){return query==='(orientation: portrait)'&&portrait}}),performance:{now:()=>now},
 requestAnimationFrame(fn){raf.push(fn);return raf.length},cancelAnimationFrame(){},setTimeout(){return 1},clearTimeout(){},Math,Number
};
ctx.window=ctx;
vm.createContext(ctx);
const source=fs.readFileSync('web/drive.js','utf8');
vm.runInContext(source,ctx);
const route={geometry:{type:'LineString',coordinates:[[101,3],[101.1,3]]}};
const fix=longitude=>({coords:{longitude,latitude:3,accuracy:10,heading:90,speed:10}});
assert.equal(els.navigationView.value,'3d','More options defaults to 3D without a saved choice');
assert.equal(els.driveMode.textContent,'3D');
assert.equal(preferences.has('lapan-driving-view'),false,'the default is not stored as an explicit choice');
ctx.LapanDrive.update(fix(101),route);
assert.equal(mapOptions.pitch,52,'the first drive defaults to 3D');
ctx.LapanDrive.stop();
vm.runInContext(source,ctx);
const previousMap=mapOptions;
els.navigationView.value='2d';
els.navigationView.onchange();
assert.equal(mapOptions,previousMap,'choosing a navigation view does not start the map');
assert.equal(preferences.get('lapan-driving-view'),'2d');
vm.runInContext(source,ctx);
assert.equal(els.navigationView.value,'2d','a saved 2D choice takes precedence over the default');
ctx.LapanDrive.update(fix(101),route);
assert.equal(mapOptions.pitch,0);
assert.equal(mapOptions.pixelRatio,1.5);
events.load();
assert.equal(ctx.LapanDrive.isReady(),true);
assert.ok(layers.some(layer=>layer.id==='lapan-route-line'));
assert.equal(basemapBuildings.layout.visibility,'none');
assert.ok(!layers.some(layer=>layer.id==='lapan-buildings'));
assert.equal(els.driveMode['aria-pressed'],'false');
assert.ok(Math.abs(eases.at(-1).bearing-90)<1,'2D follows vehicle heading');
assert.ok(eases.at(-1).offset[1]>0,'vehicle stays below centre for road ahead');
assert.equal(els.driveSpeed.textContent,'36');
basemapBuildings.layout={};
events.styledata();
assert.equal(basemapBuildings.layout.visibility,'none','a refreshed style is also kept flat');
assert.equal(eases.at(-1).duration,0,'the first fix positions the camera immediately');
now=1000;
ctx.LapanDrive.update(fix(101.001),route);
assert.equal(eases.at(-1).pitch,0);
assert.equal(eases.at(-1).duration,1000,'2D camera eases between GPS fixes');
raf.at(-1)(1500);
assert.ok(markerPos[0]>101&&markerPos[0]<101.001,'2D vehicle moves between GPS fixes');
assert.equal(sources['lapan-route'].data.features[0].geometry.coordinates[0][0],markerPos[0],'line shrinks in the same animation as the pointer');
raf.at(-1)(2000);
assert.ok(Math.abs(markerPos[0]-101.001)<.000001,'2D vehicle reaches the latest fix');
assert.equal(sources['lapan-route'].data.features[0].geometry.coordinates[0][0],101.001);
ctx.LapanDrive.setTurnArrow(arrow);
assert.equal(sources['lapan-turn-arrow'].data.features.length,2);
assert.equal(layers.find(layer=>layer.id==='lapan-turn-shaft').paint['line-color'],'#1783ee');
assert.equal(layers.find(layer=>layer.id==='lapan-turn-shaft').layout['line-cap'],'butt');
assert.equal(layers.find(layer=>layer.id==='lapan-turn-casing').paint['line-color'],'#fff');
assert.equal(layers.find(layer=>layer.id==='lapan-turn-head').paint['fill-color'],'#1783ee');
ctx.document.documentElement.dataset.skin='sunset';
ctx.LapanDrive.setTurnArrow(arrow);
assert.equal(layers.find(layer=>layer.id==='lapan-turn-shaft').paint['line-color'],'#fff4e8');
assert.equal(layers.find(layer=>layer.id==='lapan-turn-head').paint['fill-outline-color'],'#30203f');
ctx.document.documentElement.dataset.skin='adaptive';
ctx.LapanDrive.setTurnArrow(arrow);
assert.equal(layers.find(layer=>layer.id==='lapan-turn-head').paint['fill-color'],'#1783ee');

assert.equal(layers.find(layer=>layer.id==='lapan-route-line').paint['line-width'],8.4);
ctx.LapanDrive.setTurnArrow(null);
assert.equal(sources['lapan-turn-arrow'].data.features.length,0);

assert.equal(ctx.LapanDrive.remaining(route)[0][0],101.001,'Leaflet receives the same matched cutoff');

const restoreGestures=ctx.LapanDrive.suspendGestures();
assert.equal(dragEnabled,false,'active map gestures are cancelled when rotation starts');
restoreGestures();
assert.equal(dragEnabled,true,'map gestures resume once rotation settles');
assert.equal(pitchEnabled,false,'previously disabled gestures stay disabled');
const beforeRotate=eases.length;
els.map.clientWidth=800;
els.map.clientHeight=390;
ctx.LapanDrive.update(fix(101.0015),route);
assert.equal(eases.length,beforeRotate,'skip camera animation while the viewport is changing');
ctx.LapanDrive.resize();
assert.equal(eases.at(-1).center[0],101.0015,'reposition at the latest fix after rotation');
styleLoaded=false;
ctx.LapanDrive.toggle();
assert.equal(eases.at(-1).pitch,52,'toggling updates the camera while route tiles are loading');
styleLoaded=true;
assert.equal(resolution,2);
assert.equal(els.driveMode['aria-pressed'],'true');
assert.equal(els.navigationView.value,'3d','the driving toggle updates More options');
assert.equal(basemapBuildings.layout.visibility,'visible');
assert.equal(inactiveBuildings.layout.visibility,'none','layers already hidden by the style stay hidden');
assert.ok(layers.some(layer=>layer.id==='lapan-buildings'));
assert.equal(preferences.get('lapan-driving-view'),'3d');
assert.equal(markerAlignment,'viewport');
assert.ok(Math.abs(markerRotation-Math.atan(-.25)*180/Math.PI)<.01,'pointer follows the projected route in landscape');
projectedSlope=.5;
events.move();
assert.ok(Math.abs(markerRotation-Math.atan(.5)*180/Math.PI)<.01,'camera movement realigns the pointer without a GPS update');
const turningFix={coords:{...fix(101.0015).coords,heading:60}};
ctx.LapanDrive.update(turningFix,route);
assert.ok(eases.at(-1).bearing<90,'camera still follows the measured heading');
assert.ok(Math.abs(markerRotation-Math.atan(.5)*180/Math.PI)<.01,'snapped pointer follows the route instead of a divergent GPS heading');

now=2000;
ctx.LapanDrive.update(fix(101.002),route);
assert.equal(eases.at(-1).duration,1000);
raf.at(-1)(2500);
assert.ok(markerPos[0]>101.001&&markerPos[0]<101.002);
ctx.LapanDrive.toggle();
assert.equal(eases.at(-1).pitch,0);
assert.equal(resolution,1.5);
assert.ok(!layers.some(layer=>layer.id==='lapan-buildings'));
trafficListener(route);
assert.equal(sources['lapan-congestion'].data.features.length,trafficFeatures.features.length,'traffic updates repaint GL without a new GPS fix');
assert.deepEqual(finishPoint,[101.1,3],'the finish flag sits at the last route point');
const rerouted={geometry:{type:'LineString',coordinates:[[101,3],[101.2,3.01]]}};
ctx.LapanDrive.update({coords:{longitude:101.001,latitude:3,accuracy:10,heading:90,speed:10}},rerouted);
assert.deepEqual(finishPoint,[101.2,3.01],'rerouting moves the finish flag');
assert.equal(finishCount,1,'GPS updates and rerouting reuse one flag');
ctx.LapanSaved={routeKind:()=> 'home',routeIcon:kind=>({className:'saved-destination-pin saved-map-pin-'+kind,label:'Home',html:{}})};
ctx.LapanDrive.update({coords:{longitude:101,latitude:3,accuracy:10}},route);
assert.match(finishClass,/saved-map-pin-home/,'Home keeps its icon in the driving view');
ctx.LapanSaved.routeKind=()=> 'work';
ctx.LapanDrive.update({coords:{longitude:101,latitude:3,accuracy:10}},rerouted);
assert.match(finishClass,/saved-map-pin-work/,'Work keeps its icon in the driving view');
const detourRoute={geometry:{type:'LineString',coordinates:[[101,3],[101.0005,3],[101.0005,3.004],[101.001,3.004],[101.001,3],[101.003,3]]}};
ctx.LapanDrive.update(fix(101),detourRoute);
ctx.LapanDrive.update(fix(101.0015),detourRoute);
ctx.LapanDrive.update(fix(101.0016),detourRoute);
assert.equal(markerPos[0],101.0016,'the pointer snaps to the confirmed rejoin');
assert.equal(sources['lapan-route'].data.features[0].geometry.coordinates[0][0],101.0016,'the line trims immediately at the rejoin');
ctx.LapanDrive.stop();assert.equal(finishRemoved,true,'ending guidance removes the driving flag');assert.equal(ctx.LapanDrive.isReady(),false);console.log('PASS: 3D default, saved 2D and 3D choices, GPS speed, route overlays and cleanup');
els.navigationView.value='3d';
els.navigationView.onchange();
vm.runInContext(source,ctx);
assert.equal(els.navigationView.value,'3d','More options restores the saved driving view');
portrait=true;
ctx.LapanDrive.update(fix(101),route);
assert.equal(mapOptions.pitch,60,'3D starts with the forward-looking pitch in portrait');
assert.equal(mapOptions.pixelRatio,2);
events.load();
ctx.LapanDrive.update(fix(101),roundaboutRoute);
assert.equal(eases.at(-1).zoom,17.3);
assert.equal(eases.at(-1).pitch,60);
now+=1000;
ctx.LapanDrive.update(fix(101.0015),roundaboutRoute);
assert.equal(eases.at(-1).zoom,18.2,'portrait 3D zooms in on the approach');
assert.equal(eases.at(-1).pitch,60,'zooming preserves the portrait 3D pitch');
assert.equal(eases.at(-1).duration,1000,'zoom eases with GPS camera motion');
portrait=false;
ctx.LapanDrive.resize();
assert.equal(eases.at(-1).pitch,52,'3D returns to the usual pitch in landscape');
portrait=true;
ctx.LapanDrive.resize();
assert.equal(eases.at(-1).pitch,60,'rotating back restores the portrait 3D pitch');
ctx.LapanDrive.toggle();
assert.equal(eases.at(-1).zoom,17.4,'portrait 2D also zooms in');
assert.equal(eases.at(-1).pitch,0,'portrait 2D stays flat');
portrait=false;
ctx.LapanDrive.resize();
assert.equal(eases.at(-1).zoom,16.5,'landscape uses the normal zoom');
portrait=true;
ctx.LapanDrive.resize();
assert.equal(eases.at(-1).zoom,17.4,'returning to portrait resumes the roundabout zoom');
events.dragstart();
const beforePan=eases.length;
now+=1000;
ctx.LapanDrive.update(fix(101.002),roundaboutRoute);
assert.equal(eases.length,beforePan,'automatic zoom respects a manually panned map');
ctx.LapanDrive.recenter();
assert.equal(eases.at(-1).zoom,17.4);
now+=1000;
ctx.LapanDrive.update({coords:{...fix(101.0023).coords,latitude:3.00032}},roundaboutRoute);
assert.equal(eases.at(-1).zoom,17.4,'stay close at the exit');
now+=1000;
ctx.LapanDrive.update({coords:{...fix(101.0023).coords,latitude:3.0007}},roundaboutRoute);
assert.equal(eases.at(-1).zoom,16.5,'restore the normal zoom after completing the exit');
ctx.LapanDrive.update(fix(101.0016),turnRoute);
assert.equal(eases.at(-1).zoom,17.4,'portrait camera zooms near a regular turn on a new route');
now+=1000;
ctx.LapanDrive.update({coords:{...fix(101.002).coords,latitude:3.0004}},turnRoute);
assert.equal(eases.at(-1).zoom,16.5,'portrait camera returns to normal after a regular turn');
