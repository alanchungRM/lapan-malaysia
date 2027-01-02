const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('web/nav-layout.js','utf8');
function run(native=false){
 const styles=new Map(),callbacks=[],orientation={matches:false},events={};let guiding=false,observer,guidance;
 const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
 class Node {
  constructor(box){this.box=box;this.attrs=new Set();this.parentNode=null;this.nextSibling=null;this.hidden=false;this.scrollHeight=0}
  getBoundingClientRect(){return this.box}
  querySelector(sel){return sel==='.speed-chip'?speed:sel==='.limit-sign'?limit:{}}
  hasAttribute(k){return this.attrs.has(k)}
  toggleAttribute(k,on){on?this.attrs.add(k):this.attrs.delete(k)}
  removeAttribute(k){this.attrs.delete(k)}
  insertBefore(node,before){node.parentNode=this;node.before=before}
 }
 const turn=new Node(rect(12,36,310,105)),footer=new Node(rect(12,280,310,105)),rail=new Node(rect(710,48,45,250)),controls=new Node(rect(785,160,50,200)),speed=new Node(rect(680,295,72,65)),limit=new Node(rect(600,295,64,65)),junction=new Node(rect(12,141,310,158)),hud=new Node(rect(0,0,0,0)),home=new Node(rect(0,0,0,0));junction.parentNode=turn;const next={parentNode:turn};junction.nextSibling=next;for(const node of [turn,footer,rail,controls])node.parentNode=home;
 const root={clientWidth:393,clientHeight:852,style:{getPropertyValue:k=>styles.get(k),setProperty:(k,v)=>styles.set(k,v)}};
 const body=new Node(rect(0,0,0,0));body.classList={contains:()=>guiding};
 const el={junctionPreview:junction,navpanel:turn,navBar:footer,routeRail:rail,driveControls:controls,driveHud:hud};
 const document={documentElement:root,body,getElementById:k=>el[k],querySelector:()=>null};
 vm.runInNewContext(source,{document,window:{ResizeObserver:true,navigator:{userAgent:native?'LapanMy-Android/1.0.15':'Safari'},addEventListener:(k,v)=>events[k]=v},ResizeObserver:class{constructor(fn){observer=fn}observe(){}},MutationObserver:class{constructor(fn){this.fn=fn}observe(node){if(node===body)guidance=this.fn}},matchMedia:()=>orientation,requestAnimationFrame:fn=>callbacks.push(fn),setTimeout:()=>1,clearTimeout(){}});
 function flush(){while(callbacks.length)callbacks.shift()()}
 guiding=true;guidance();flush();assert.equal(junction.parentNode,turn);
 orientation.matches=true;root.clientWidth=852;root.clientHeight=393;events.resize();flush();
 if(native){assert.equal(junction.parentNode,turn);return}
 assert.equal(junction.parentNode,hud);assert.ok(junction.hasAttribute('data-landscape-junction'));assert.ok(!junction.hasAttribute('data-landscape-no-room'));
 const x=parseInt(styles.get('--junction-landscape-left')),w=parseInt(styles.get('--junction-landscape-width')),y=parseInt(styles.get('--junction-landscape-top')),h=parseInt(styles.get('--junction-landscape-height'));
 assert.ok(x>=turn.box.right+12&&x+w<=rail.box.left-10,'panel fits between left instructions and right rail');assert.ok(y+h<=speed.box.top-8,'lower speed card stays clear');
 root.clientWidth=568;rail.box=rect(460,48,45,250);controls.box=rect(516,160,50,200);events.resize();flush();assert.ok(junction.hasAttribute('data-landscape-no-room'),'no overlap in narrow landscape');
 root.clientWidth=852;rail.box=rect(710,48,45,250);controls.box=rect(785,160,50,200);events.resize();flush();assert.ok(!junction.hasAttribute('data-landscape-no-room'),'restored room shows pending preview');assert.equal(junction.parentNode,hud);
 orientation.matches=false;root.clientWidth=393;root.clientHeight=852;events.resize();flush();assert.equal(junction.parentNode,turn);assert.equal(junction.before,next);assert.ok(!junction.hasAttribute('data-landscape-junction'));
 orientation.matches=true;root.clientWidth=852;root.clientHeight=393;events.resize();flush();guiding=false;guidance();flush();assert.equal(junction.parentNode,turn,'stop guidance restores original position');
}
run();run(true);
const css=fs.readFileSync('web/drive-ui.css','utf8');
assert.match(css,/#junctionPreview\[data-landscape-no-room\]/);
assert.match(css,/body\.guiding:has\(#navpanel\[data-mode="status"\]\) #junctionPreview/);
assert.match(css,/body\.guiding\.details-open #junctionPreview/);
assert.match(css,/reportAsk:not\(\.hidden\)/);
console.log('PASS: landscape reparent, fit, controls, rail, rotation, narrow fallback, stop, native exclusion and warning priority');
