const assert=require('node:assert/strict'),fs=require('node:fs');
const {routeSafetyNote,appendSafetyNote,alignmentLabel,label}=require('../web/routing.js');
const base={provider:'TomTom',vehicle:'car',closureCheckedAt:'2026-12-15T05:35:00Z'};
for(const route of [base,{...base,geometryAlignment:'matched'},{...base,geometryAlignment:'partial'},{...base,geometryAlignment:'fallback',alignmentReason:'shape-size'},{...base,provider:'HERE'}]){
 assert.equal(routeSafetyNote(route),'');
 let writes=0;appendSafetyNote({ownerDocument:{createElement(){throw Error('no diagnostic panel')}},append(){writes++}},route);assert.equal(writes,0);
}
for(const [route,warning] of [
 [{...base,provider:'Valhalla'},'Road closures not checked.'],
 [{...base,provider:'OSRM'},'Road closures not checked.'],
 [{...base,vehicle:'motorcycle',provider:'Valhalla'},'Road closures not checked. Motorcycle restrictions may be incomplete.'],
 [{...base,vehicle:'motorcycle'},'Motorcycle restrictions may be incomplete. Obey road signs.'],
 [{...base,vehicle:'truck'},'Route preview only. Check posted restrictions.'],
 [{...base,kebunSlip:true},'Slip-road traffic and closures not verified.'],
 [{...base,generalJunction:{bounds:{}}},'Slip-road traffic and closures not verified.']
]){
 assert.equal(routeSafetyNote(route),warning);
 const nodes=[],card={ownerDocument:{createElement(tag){assert.equal(tag,'small');return {}}},append(node){nodes.push(node)}};
 appendSafetyNote(card,route);assert.deepEqual(nodes,[{className:'route-safety-note',textContent:warning}]);
 assert.ok(fs.readFileSync('web/i18n-ms.js','utf8').includes(JSON.stringify(warning)));
}
const app=fs.readFileSync('web/app.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
assert.doesNotMatch(app,/routeBasis|LapanRouting\.label\(/);
assert.doesNotMatch(html,/id="routeBasis"|class="route-basis/);
assert.equal((app.match(/appendSafetyNote\?\.\(/g)||[]).length,2);
assert.match(html,/id="routes"/);assert.match(html,/id="routecount"/);assert.match(html,/id="trafficBasis"/);
assert.match(alignmentLabel({...base,geometryAlignment:'fallback',alignmentReason:'shape-size'}),/too many geometry points/);
assert.match(label({...base,geometryAlignment:'fallback',alignmentReason:'shape-size'}),/too many geometry points/);
console.log('PASS: no route diagnostic panel or duplicate provider status; normal route cards unchanged; safety warnings retained for fallback/vehicle/corrected junctions; diagnostic labels preserved');
