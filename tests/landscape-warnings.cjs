const assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),vm=require('node:vm');
const css=readFileSync('web/drive-ui.css','utf8');
assert.match(css,/#navWarnings\[data-landscape-warning\]\{\s*position:fixed/);
assert.match(css,/white-space:normal;overflow-wrap:anywhere/);
assert.match(css,/data-warning-dismissed\]\{display:none!important\}/);
function run(ua=''){
 const nodes={},queue=[],events={},measurements=new Map();let guidance,observer,resize;
 function element(id,rect={left:0,right:0,top:0,bottom:0,width:0,height:0}){
  const attrs=new Set(),classes=new Set(),handlers={};
  return nodes[id]={id,attrs,classes,hidden:false,textContent:'',nextSibling:null,parentNode:null,
   classList:{contains(x){return classes.has(x)}},
   toggleAttribute(name,on){if(on)attrs.add(name);else attrs.delete(name)},
   hasAttribute(name){return attrs.has(name)},addEventListener(name,fn){handlers[name]=fn},
   click(){handlers.click?.()},getBoundingClientRect(){return rect},querySelector(){return {}},
   insertBefore(child){child.parentNode=this}};
 }
 const body=element('body'),turn=element('navpanel',{left:12,right:276,top:36,bottom:128,width:264,height:92}),footer=element('navBar',{left:12,right:276,top:250,bottom:345,width:264,height:95});
 const rail=element('routeRail',{left:610,right:665,top:48,bottom:270,width:55,height:222}),controls=element('driveControls',{left:450,right:718,top:282,bottom:348,width:268,height:66});
 const tray=element('driveMore'),hud=element('driveHud'),warnings=element('navWarnings',{left:430,right:718,top:36,bottom:116,width:288,height:80}),dismiss=element('dismissDriveWarning'),report=element('reportAsk'),feedback=element('navFeedback');
 warnings.parentNode=turn;for(const node of [turn,footer,controls,rail,report,feedback])node.parentNode=body;
 const rows=['hazardWarning','cameraWarning','reportWarning','limitWarning'].map(id=>element(id));
 rows.forEach(n=>{n.classes.add('hidden');n.parentNode=warnings});
 const orientation={matches:false,addEventListener(_,fn){events.orientation=fn}};
 const root={clientHeight:360,style:{getPropertyValue:k=>measurements.get(k),setProperty:(k,v)=>measurements.set(k,v)}};
 const document={documentElement:root,body,getElementById:id=>nodes[id],querySelector:()=>null};
 vm.runInNewContext(readFileSync('web/nav-layout.js','utf8'),{document,window:{navigator:{userAgent:ua},ResizeObserver:true,addEventListener:(e,f)=>events[e]=f},matchMedia:()=>orientation,requestAnimationFrame:f=>queue.push(f),setTimeout:()=>1,clearTimeout(){},ResizeObserver:class{constructor(fn){resize=fn}observe(){}},MutationObserver:class{constructor(fn){this.fn=fn}observe(n){if(n===body)guidance=this.fn;else if(rows.includes(n))observer=this.fn}}});
 const flush=()=>{while(queue.length)queue.shift()()};
 const rotate=value=>{orientation.matches=value;events.orientation();flush()};
 const alert=(n,message)=>{n.classes.delete('hidden');n.textContent=message;observer?.();flush()};
 body.classes.add('guiding');guidance();flush();
 assert.equal(warnings.parentNode,turn,'portrait unchanged');
 rotate(true);
 if(ua){assert.equal(warnings.parentNode,turn,'native layout preserved');assert.equal(warnings.hasAttribute('data-landscape-warning'),false);return}
 assert.equal(warnings.parentNode,hud,'landscape warning leaves clipped turn card');
 assert.equal(dismiss.hidden,true);
 alert(rows[1],'Speed camera in 350 m');
 assert.equal(dismiss.hidden,false);
 assert.equal(warnings.hasAttribute('data-warning-visible'),true);
 assert.equal(measurements.get('--landscape-warning-left'),'286px');
 assert.equal(measurements.get('--landscape-warning-max'),'234px');
 assert.equal(measurements.get('--rail-card-top'),'128px','rail clears warning');
 dismiss.click();flush();
 assert.equal(rows[1].hasAttribute('data-warning-dismissed'),true);
 alert(rows[1],'Speed camera in 300 m');
 assert.equal(dismiss.hidden,true,'distance refresh cannot reopen a dismissed warning');
 alert(rows[0],'Flooding ahead · 250 m');
 assert.equal(dismiss.hidden,false,'distinct warning is available');
 dismiss.click();flush();assert.equal(rows[0].hasAttribute('data-warning-dismissed'),true);
 rows[1].classes.add('hidden');observer();flush();
 alert(rows[1],'Speed camera in 400 m');
 assert.equal(rows[1].hasAttribute('data-warning-dismissed'),false,'new activation rearms');
 rotate(false);assert.equal(warnings.parentNode,turn);assert.equal(dismiss.hidden,true);assert.equal(rows[0].hasAttribute('data-warning-dismissed'),false);
 rotate(true);body.classes.delete('guiding');guidance();flush();assert.equal(warnings.parentNode,turn);assert.equal(dismiss.hidden,true);
}
run();run('LapanMy-Android/1');run('LapanMy-AndroidAuto/1');
console.log('PASS: landscape warning relocation, available dimensions, route rail clearance, dismissal, distance updates, rearming, orientation, native exclusion');
