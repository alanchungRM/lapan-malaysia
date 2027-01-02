// Schematic driver-eye preview; signs and lane arrows only from the selected maneuver’s provider data.
(function(root){
const KEY='lapan-junction-preview';
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
// Only explicit Malaysian expressway references are shown. Never add an E
// prefix to bare federal/state road numbers or use an exit number as a road number.
function expresswayRefs(value){
 if(typeof value!=='string')return [];
 return [...new Set(value.split(/[;,/]/).map(s=>s.trim().toUpperCase().replace(/^E\s+/,'E')).filter(s=>/^E[1-9][0-9]{0,2}[A-Z]?$/.test(s)))].slice(0,3);
}
function highwayContext(previous,step){
 if(step?.junctionSuppressed)return null;
 const type=step?.maneuver?.type,branch=['fork','off ramp','on ramp'].includes(type),target=expresswayRefs(step?.ref);
 if(target.length&&(branch||(['turn','end of road'].includes(type)&&(step?.junction?.motorwayBefore===true||step?.junction?.motorwayAfter===true))))return {refs:target,from:false};
 // Off-ramps can lead to a road without an E number. Show the known approach
 // highway only with explicit motorway evidence, and label it FROM, not the exit road.
 const approach=expresswayRefs(previous?.ref);
 if(type==='off ramp'&&approach.length&&(step?.junction?.motorwayBefore===true||previous?.junction?.motorwayAfter===true)&&
   (step?.junction?.sign||step.exits||step?.junction?.lanes?.some(l=>l.recommended?.length)))return {refs:approach,from:true};
 return null;
}
function direction(previous,step){
 const m=step?.maneuver;
 if(!m||!point(m.location)||!highwayContext(previous,step))return null;
 const modifier=typeof m.modifier==='string'?m.modifier.replace(/^slight |^sharp /,''):null;
 const branch=['fork','off ramp','on ramp'].includes(m.type);
 if(!['left','right'].includes(modifier)||(!branch&&!['turn','end of road'].includes(m.type)))return null;
 // A fork/ramp needs provider sign, exit or lane evidence, not a guessed split.
 if(branch&&!step.junction?.sign&&!step.exits&&!step.junction?.lanes?.some(l=>l.recommended?.length))return null;
 const before=previous?.geometry?.coordinates,after=step?.geometry?.coordinates;
 if(!Array.isArray(before)||!Array.isArray(after)||before.length<2||after.length<2)return null;
 const anchor=m.location,cos=Math.cos(anchor[1]*Math.PI/180);
 const vector=p=>[(p[0]-anchor[0])*111320*cos,(p[1]-anchor[1])*111320];
 const gap=p=>point(p)?Math.hypot(...vector(p)):Infinity;
 if(gap(before.at(-1))>6||gap(after[0])>6)return null;
 // Check the actual adjacent geometry agrees with the instruction. Take a
 // point up to 25m away, interpolating segments that are longer than that.
 function arm(coords){
  let near=null;
  for(const p of coords){
   if(!point(p))return null;
   const v=vector(p),n=Math.hypot(...v);
   if(n<4)continue;
   if(n>=25)return v.map(x=>x*25/n);
   near=v;
  }
  return near;
 }
 const a=arm(before.slice().reverse()),b=arm(after);
 if(!a||!b)return null;
 const cross=(-a[0])*b[1]-(-a[1])*b[0],dot=(-a[0])*b[0]+(-a[1])*b[1];
 const angle=Math.atan2(cross,dot)*180/Math.PI;
 // Motorway slip roads often diverge by only a few degrees. Accept a
 // shallower fork/ramp only when verified motorway metadata AND a matching
 // provider-recommended lane corroborate the maneuver. Never accept straight
 // or opposite geometry, missing lane data, or a local/unverified road.
 const motorway=step.junction?.motorwayBefore===true||step.junction?.motorwayAfter===true||previous?.junction?.motorwayAfter===true;
 const confirmedShallow=branch&&motorway&&panelData(step,modifier,previous).lanes.some(l=>l.recommended.length);
 const minimum=confirmedShallow?2:branch||m.modifier.startsWith('slight ')?8:40;
 if(Math.abs(angle)<minimum||Math.abs(angle)>140)return null;
 return (angle>0?'left':'right')===modifier?modifier:null;
}
const threshold=speed=>Math.max(150,Math.min(250,Number.isFinite(speed)&&speed>=0?speed*9:150));
function createController({paint,storage,clock,available=true}){
 let enabled=available,route=null,index=null,dismissed=false,visible=null,timer=null;
 try{if(storage?.getItem(KEY)==='false')enabled=false}catch{}
 function hide(){if(timer!==null){clock.clear(timer);timer=null}if(visible!==null){visible=null;paint(null)}}
 function reset(){hide();route=null;index=null;dismissed=false}
 function update(input){
  if(input.route!==route||input.index!==index){reset();route=input.route;index=input.index}
  const {distance,accuracy,speed}=input;
  if(!enabled||dismissed||!route||!Number.isFinite(distance)||distance<8||!Number.isFinite(accuracy)||accuracy<0||accuracy>40||distance>threshold(speed)+(visible?20:0)){hide();return}
  const side=direction(input.previous,input.step);
  if(!side){hide();return}
  if(visible!==side){visible=side;paint(side,input)}
  if(timer!==null)clock.clear(timer);
  timer=clock.set(hide,15000);
 }
 return {update,hide,reset,dismiss(){dismissed=true;hide()},enabled:()=>enabled,setEnabled(value){enabled=available&&!!value;try{storage?.setItem(KEY,String(enabled))}catch{}if(!enabled)hide()}};
}
const laneIcons={STRAIGHT:'↑',SLIGHT_LEFT:'↖',LEFT:'↰',SHARP_LEFT:'↰',SLIGHT_RIGHT:'↗',RIGHT:'↱',SHARP_RIGHT:'↱',LEFT_U_TURN:'↶',RIGHT_U_TURN:'↷',U_TURN:'↶'};
const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,160):'';
function panelData(step,side,previous){
 const data=step?.junction;
 const sign=clean(data?.sign),road=clean(step?.name),ref=clean(step?.ref),exit=clean(step?.exits);
 let lanes=Array.isArray(data?.lanes)?data.lanes:[];
 const valid=d=>Object.hasOwn(laneIcons,d);
 const matches=d=>side==='left'?['LEFT','SLIGHT_LEFT','SHARP_LEFT'].includes(d):['RIGHT','SLIGHT_RIGHT','SHARP_RIGHT'].includes(d);
 if(lanes.length>8||!lanes.every(l=>Array.isArray(l?.directions)&&l.directions.length&&l.directions.length<=4&&l.directions.every(valid)&&
   Array.isArray(l.recommended)&&l.recommended.every(d=>valid(d)&&l.directions.includes(d)&&matches(d)))||
   !lanes.some(l=>l.recommended.length))lanes=[];
 return {sign,road,ref,exit,lanes,highway:highwayContext(previous,step),branch:['fork','off ramp','on ramp'].includes(step?.maneuver?.type)&&lanes.some(l=>l.directions.includes('STRAIGHT')&&!l.recommended.length)};
}
const api={direction,threshold,createController,panelData,highwayContext,expresswayRefs};
if(typeof module==='object')module.exports=api;
if(!root.document)return;
const doc=root.document,card=doc.getElementById('junctionPreview'),check=doc.getElementById('showJunctionPreview'),close=doc.getElementById('closeJunctionPreview');
if(!card||!check||!close)return;
const available=!/LapanMy[-/ ]|AndroidAuto/i.test(root.navigator?.userAgent||'');
let storage;try{storage=root.localStorage}catch{}
function render(card,side,input){
 card.hidden=!side;
 if(!side){delete card.dataset.direction;delete card.dataset.branch;return}
 card.dataset.direction=side;
 const model=panelData(input?.step,side,input?.previous);
 card.dataset.branch=model.branch?'true':'false';
 const board=card.querySelector('.junction-sign'),label=card.querySelector('.junction-sign-label'),name=card.querySelector('.junction-sign-name'),extra=card.querySelector('.junction-sign-extra'),badge=card.querySelector('.junction-sign-ref'),arrow=card.querySelector('.junction-sign-arrow'),row=card.querySelector('.junction-lanes');
 if(!board||!label||!name||!extra||!arrow||!row)return;
 const tr=text=>root.LapanI18n?.t?.(text)||text;
 board.hidden=!(model.sign||model.road||model.ref||model.exit);
 board.dataset.sign=model.sign?'true':'false';
 label.textContent=tr(model.sign?'Signpost':'Road ahead');
 name.textContent=model.sign||model.road||model.ref||tr('Exit');
 const highway=model.highway,showBadge=!!highway?.refs.length;
 if(badge){badge.hidden=!showBadge;badge.textContent=showBadge?(highway.from?tr('From')+' ':'')+highway.refs.join(' / '):''}
 extra.textContent=[model.exit?tr('Exit')+' '+model.exit:'',model.ref&&!expresswayRefs(model.ref).length&&model.ref!==name.textContent?model.ref:'',model.sign&&model.road&&!model.sign.toLowerCase().includes(model.road.toLowerCase())?model.road:''].filter(Boolean).join(' · ');
 extra.hidden=!extra.textContent;
 arrow.textContent=side==='left'?(model.branch?'↖':'↰'):(model.branch?'↗':'↱');
 row.replaceChildren();row.hidden=!model.lanes.length;
 for(const lane of model.lanes){
  const box=doc.createElement('span');box.className='junction-lane';box.dataset.recommended=String(!!lane.recommended.length);
  for(const d of lane.directions){const icon=doc.createElement('span');icon.textContent=laneIcons[d];icon.dataset.follow=String(lane.recommended.includes(d));box.append(icon)}
  box.setAttribute('aria-label',lane.recommended.length?tr('Recommended lane'):tr('Other lane'));row.append(box);
 }
}
const controller=createController({available,storage,clock:{set:(fn,ms)=>root.setTimeout(fn,ms),clear:id=>root.clearTimeout(id)},paint(side,input){render(card,side,input)}});
check.checked=controller.enabled();
if(!available)doc.getElementById('junctionPreviewSetting').hidden=true;
check.addEventListener('change',()=>controller.setEnabled(check.checked));
close.addEventListener('click',()=>controller.dismiss());
root.LapanJunctionPreview=controller;

})(typeof window==='object'?window:globalThis);
