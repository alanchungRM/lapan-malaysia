const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

const styles=new Map(), callbacks=[], attrs=new Set(), orientation={matches:false};
const root={clientHeight:820,style:{
 getPropertyValue:name=>styles.get(name),
 setProperty:(name,value)=>styles.set(name,value),
}};
const turn={getBoundingClientRect:()=>({left:12,right:399,bottom:232,width:387,height:168})};
const footer={getBoundingClientRect:()=>({left:12,right:399,top:702,width:387,height:102})};
const rail={
 getBoundingClientRect:()=>({left:12,right:69,width:57}),
 querySelector:()=>({}),
 hasAttribute:name=>attrs.has(name),
 toggleAttribute(name,on){if(on)attrs.add(name);else attrs.delete(name)},
};
const mapWrap={insertBefore(node,before){node.parentNode=this;assert.equal(before,node.nextSibling)}};
const controls={parentNode:mapWrap,nextSibling:{},getBoundingClientRect:()=>({left:810,width:44})};
controls.nextSibling.parentNode=mapWrap;
for(const node of [turn,rail]){node.parentNode=mapWrap;node.nextSibling={parentNode:mapWrap}}
const feedback={parentNode:mapWrap,nextSibling:{parentNode:mapWrap}};
const tray={getBoundingClientRect:()=>({width:0,height:0})};
let hudMounts=0;
const hud={
 showPopover(){assert.fail('the HUD must not enter the browser top layer')},
 insertBefore(node,before){assert.equal(before,null);node.parentNode=this;hudMounts++},
};
const reportDialog={open:false,close(){this.open=false}};
const elements={reportDialog,driveHud:hud,navFeedback:feedback,driveMore:tray,navBar:footer,navpanel:turn,routeRail:rail,driveControls:controls};
const events={};
let observer, guidance, guiding=false;
const body={classList:{contains:()=>guiding},insertBefore(node,before){node.parentNode=this;assert.equal(before,null)}};
footer.parentNode=body;
let hit,buildHeight=20;
const build={getBoundingClientRect:()=>({height:buildHeight})};
const document={querySelector:selector=>selector==='.staging-build'?build:null,elementFromPoint:()=>hit,documentElement:root,body,getElementById:id=>elements[id]};
const browser={ResizeObserver:true,addEventListener:(event,fn)=>{events[event]=fn}};
vm.runInNewContext(readFileSync('web/nav-layout.js','utf8'),{
 document,setTimeout:()=>1,clearTimeout(){},matchMedia:()=>orientation,requestAnimationFrame:fn=>callbacks.push(fn),
 window:browser,
 ResizeObserver:class{constructor(fn){observer=fn}observe(){}},
 MutationObserver:class{constructor(fn){this.fn=fn}observe(target){if(target===body)guidance=this.fn}},
});
function measure(){callbacks.shift()()}
guiding=true;
guidance();
measure();
assert.equal(controls.parentNode,hud,'driving controls are outside the map layer');
assert.equal(footer.parentNode,hud);
assert.equal(feedback.parentNode,hud,'warning and spinner stay in a common viewport stack');
assert.equal(styles.get('--nav-turn-bottom'),'232px');
assert.equal(styles.get('--rail-card-top'),'252px');
assert.equal(styles.get('--nav-build-height'),'20px');
buildHeight=34;
observer();
measure();
assert.equal(styles.get('--nav-build-height'),'34px','wrapped staging status reserves its measured height');
assert.match(readFileSync('web/mobile.css','utf8'),/@media\(orientation:portrait\)\{[^}]+}\s*body.guiding .navpanel\{top:calc\(env\(safe-area-inset-top,0px\) \+ var\(--nav-build-height,0px\) \+ 6px\)/);
assert.equal(styles.get('--rail-card-bottom'),'138px');
assert.equal(attrs.has('data-no-room'),false);
turn.getBoundingClientRect=()=>({left:12,right:399,bottom:648,width:387,height:580});
observer();
measure();
assert.equal(styles.get('--nav-turn-bottom'),'648px','feedback follows a turn card that expands');
assert.equal(attrs.has('data-no-room'),true,'hide the rail if both cards occupy the available space');

const mapBox={left:0,right:900,width:900,height:400};
const portraitMap={left:0,top:52,right:411,width:411,height:768};
const portraitOffset=()=>Array.from(browser.LapanNavLayout.cameraOffset(portraitMap));
assert.deepEqual(portraitOffset(),[0,222],'portrait leaves clearance above the arrival card');
footer.getBoundingClientRect=()=>({left:12,right:399,top:590,width:387,height:170});
assert.deepEqual(portraitOffset(),[0,110],'a taller arrival card moves the pointer up');
footer.getBoundingClientRect=()=>({left:12,right:399,top:760,width:387,height:48});
assert.ok(Math.abs(portraitOffset()[1]-230.4)<.01,'portrait caps the pointer position at 80% of map height');
orientation.matches=true;
root.clientHeight=400;
rail.getBoundingClientRect=()=>({left:710,right:767,width:57});
turn.getBoundingClientRect=()=>({left:12,right:390,bottom:210,width:378,height:146});
footer.getBoundingClientRect=()=>({left:12,right:390,top:270,width:378,height:102});
events.resize();
measure();
assert.equal(styles.get('--rail-card-top'),'0px');
assert.equal(styles.get('--rail-card-bottom'),'0px');
assert.equal(styles.get('--rail-label-width'),'57px');
assert.equal(styles.get('--nav-feedback-top'),'64px');
assert.equal(styles.get('--nav-feedback-side-left'),'402px','landscape feedback begins beside both left-side cards');
const [x,y]=browser.LapanNavLayout.cameraOffset(mapBox);
assert.equal(x,96,'the pointer is centred between the cards and right-side rail');
assert.ok(y>0,'leave room to see the route ahead');
assert.equal(attrs.has('data-no-room'),false);
turn.getBoundingClientRect=()=>({left:12,right:739,bottom:210,width:727,height:146});
observer();
measure();
assert.equal(styles.get('--rail-card-top'),'230px','also clear a wide landscape turn card');
assert.equal(turn.parentNode,hud);assert.equal(rail.parentNode,body);
assert.equal(controls.parentNode,hud,'rotation keeps the same control nodes in the viewport');
const clickMore=()=>{tray.getBoundingClientRect=()=>({left:700,right:840,width:140,height:100});guidance();measure()};
clickMore();
assert.equal(attrs.has('data-no-room'),true,'an overlapping open tray keeps its tap area clear');
orientation.matches=false;root.clientHeight=820;
rail.getBoundingClientRect=()=>({left:12,right:69,width:57});
turn.getBoundingClientRect=()=>({left:12,right:399,bottom:232,width:387,height:168});
footer.getBoundingClientRect=()=>({left:12,right:399,top:702,width:387,height:102});
events.orientationchange();measure();
assert.equal(styles.get('--rail-card-top'),'252px');
assert.equal(attrs.has('data-no-room'),false);
assert.equal(hudMounts,4,'the same controls stay mounted across both rotations and the landscape action');
assert.equal(controls.parentNode,hud);
assert.equal(footer.parentNode,hud);
const reportButton={closest:()=>reportButton};
const endButton={closest:()=>endButton};
const down=target=>events.pointerdown({target,isPrimary:true,pointerType:'touch',pointerId:1});
function click(target,detail=1){
 let blocked=false;
 events.click({target,detail,pointerType:'touch',preventDefault(){blocked=true},stopImmediatePropagation(){}});
 return blocked;
}
reportDialog.open=true;
hit=reportButton;
down(reportButton);
events.orientationchange();
assert.equal(reportDialog.open,false,'rotation dismisses a pending road report');
assert.equal(click(reportButton),true,'a pre-rotation touch cannot activate a post-rotation control');
down(endButton);
assert.equal(click(endButton),true,'ignore a stale target when the tap hits another control');
hit=endButton;
down(endButton);
assert.equal(click(endButton),false,'the first fresh touch can activate its current target');
assert.equal(click(endButton,0),false,'keyboard activation continues to work');
guiding=false;
guidance();
measure();
assert.equal(footer.parentNode,body);
assert.equal(controls.parentNode,mapWrap,'planning recenter returns to the map');
assert.equal(feedback.parentNode,mapWrap,'feedback returns to its original map location after navigation');
console.log('PASS: route bar spacing in portrait, landscape and after a card resizes');
const css=readFileSync('web/drive-ui.css','utf8');
assert.match(css,/#driveHud\{display:contents\}/,'the HUD does not add a viewport hit surface');
assert.doesNotMatch(css,/#driveHud:popover-open/);
const page=readFileSync('web/index.html','utf8');
assert.match(page,/id="driveHud"[\s\S]*src="nav-layout\.js"/,'the HUD exists when the layout script runs');

const mobile=readFileSync('web/mobile.css','utf8');
assert.match(page,/<div id="navFeedback"><button id="awakeWarning"[^>]+>[^<]+<\/button><div id="navigationProgress"[^>]+><\/div><\/div>/,'awake warning and spinner are ordered in the same stack');
assert.match(mobile,/body\.guiding #navFeedback\{[^}]*display:flex;flex-direction:column;[^}]*gap:8px;[^}]*top:calc\(var\(--nav-turn-bottom,100px\) \+ 8px\)/,'portrait stack clears the actual navigation card');
assert.match(mobile,/body\.guiding #navFeedback #navigationProgress\{[^}]*position:static;transform:none/,'progress flows beneath a visible warning without overlap');
assert.match(mobile,/body\.guiding #navFeedback\{[^}]*left:var\(--nav-feedback-side-left,42vw\)/,'landscape feedback clears the left-side cards');
assert.match(mobile,/#navigationProgress\[hidden\]\{display:none\}/,'hidden progress does not reserve space');
assert.doesNotMatch(css,/#driveHud #awakeWarning[^}]*position:fixed/,'warning is not independently fixed behind the navigation card');
console.log('PASS: wake warning and route-drawing status share a non-overlapping responsive stack');
