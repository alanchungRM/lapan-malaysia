import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createRequire} from 'node:module';import vm from 'node:vm';
const require=createRequire(import.meta.url),directions=require('../web/directions.js');
// HERE v8 /openapi VehicleAction.discriminator.mapping and TurnActionDirection,
// checked 6 November 2026. Test each documented vehicle action, including middle forks.
const actions={depart:'depart',arrive:'arrive',continue:'continue',ramp:'on ramp',exit:'off ramp',roundaboutPass:'roundabout',roundaboutEnter:'roundabout',roundaboutExit:'exit roundabout',uTurn:'turn',turn:'turn',keep:'fork',enterHighway:'on ramp',continueHighway:'continue'};
const prefix="const routePoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=99&&p[0]<=120&&p[1]>=.8&&p[1]<=7.6;";
const src=prefix+(await readFile('worker/here.js','utf8'))+'\nexport {normalizeHereRoute};';globalThis.LapanRoadRestrictions={blocked:()=>false};
const {normalizeHereRoute}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
// 2D flexible polyline for three synthetic points; no user locations or journeys.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';const u=value=>{let n=BigInt(value),s='';while(n>31n){s+=alphabet[Number(n&31n)|32];n>>=5n}return s+alphabet[Number(n)]};const polyline=u(1)+u(5)+u(600000)+u(20200000)+u(0)+u(1000)+u(0)+u(1000);
const fixture=()=>({sections:[{type:'vehicle',summary:{duration:600,length:1100},polyline,turnByTurnActions:[{action:'depart',offset:0,duration:300,length:550},{action:'turn',direction:'right',offset:1,duration:300,length:550},{action:'arrive',offset:2,duration:0,length:0}]}]});
for(const [action,type]of Object.entries(actions)){const raw=fixture();if(!['depart','arrive'].includes(action))raw.sections[0].turnByTurnActions[1].action=action;const r=normalizeHereRoute(raw,new Date().toISOString()),step=r.legs[0].steps[['depart','arrive'].includes(action)?action==='depart'?0:2:1];assert.equal(step.maneuver.type,type,action);if(action==='uTurn')assert.equal(step.maneuver.modifier,'uturn');}
for(const direction of ['left','right','middle']){const raw=fixture();Object.assign(raw.sections[0].turnByTurnActions[1],{action:'keep',direction});const step=normalizeHereRoute(raw,new Date().toISOString()).legs[0].steps[1];assert.equal(step.maneuver.modifier,direction==='middle'?'straight':direction);if(direction==='middle'){assert.equal(step.maneuver.branch,'middle');assert.equal(directions.format(step),'Keep to the middle');assert.equal(directions.speech(step),'Keep to the middle');assert.equal(directions.iconName(step),'straight');}}
for(const action of ['enterHighway','ramp','continueHighway']){const raw=fixture();Object.assign(raw.sections[0].turnByTurnActions[1],{action,direction:'middle'});const step=normalizeHereRoute(raw,new Date().toISOString()).legs[0].steps[1];assert.equal(step.maneuver.modifier,'straight');assert.equal(step.maneuver.branch,'middle');if(action!=='continueHighway'){assert.equal(directions.format(step),'Take the middle ramp');assert.equal(directions.speech(step),'Take the middle ramp');assert.equal(directions.compact(step).action,'Middle ramp');}}
const middleStep={maneuver:{type:'fork',modifier:'straight',branch:'middle'}};assert.equal(directions.compact(middleStep).action,'Keep middle');const dictionary={};vm.runInNewContext(await readFile('web/i18n-ms.js','utf8'),{window:{LapanI18n:{add:d=>Object.assign(dictionary,d)}}});globalThis.LapanI18n={lang:()=> 'ms',speechLang:()=> 'ms',t:key=>dictionary[key]||key};assert.equal(directions.format(middleStep),'Kekal di tengah');assert.equal(directions.speech(middleStep),'Kekal di tengah');assert.equal(directions.compact(middleStep).action,'Kekal tengah');const middleRamp={maneuver:{type:'on ramp',modifier:'straight',branch:'middle'}};assert.equal(directions.format(middleRamp),'Ambil susur tengah');assert.equal(directions.speech(middleRamp),'Ambil susur tengah');assert.equal(directions.compact(middleRamp).action,'Susur tengah');delete globalThis.LapanI18n;
const invalid=fixture();invalid.sections[0].turnByTurnActions[1].direction='diagonal';assert.throws(()=>normalizeHereRoute(invalid,'test'),/Unsupported HERE direction/);invalid.sections[0].turnByTurnActions[1].action='invented-action';assert.throws(()=>normalizeHereRoute(invalid,'test'),/Invalid HERE action/);
console.log('PASS: all 13 documented HERE vehicle actions, all three fork directions, middle-branch text/voice/arrow, and rejection of invalid guidance');

const signed=fixture();
Object.assign(signed.sections[0].turnByTurnActions[1],{action:'exit',direction:'left',exitSign:{number:[{value:'508',language:'en-GB'}]}});
const signedStep=normalizeHereRoute(signed,'test').legs[0].steps[1];
assert.equal(signedStep.exits,'508');
assert.equal(directions.speech(signedStep),'Take exit 508 on the left');
Object.assign(signed.sections[0].turnByTurnActions[1],{action:'enterHighway',direction:'right',exitSign:undefined});
const entrance=normalizeHereRoute(signed,'test').legs[0].steps[1];
assert.equal(directions.speech(entrance),'Take the ramp on the right');
