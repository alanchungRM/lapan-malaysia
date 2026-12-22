(()=>{
 const root=document.documentElement,footer=document.getElementById('navBar'),turn=document.getElementById('navpanel');
 const rail=document.getElementById('routeRail'),distance=rail.querySelector('.rail-distance');
 const controls=document.getElementById('driveControls');
 const hud=document.getElementById('driveHud');
 const build=document.querySelector?.('.staging-build');
 const actions=['reportAsk','navFeedback'].map(id=>document.getElementById(id));
 const overlays=[controls,turn,footer,rail,...actions].filter(Boolean).map(node=>({node,home:node.parentNode,next:node.nextSibling}));
 const tray=document.getElementById('driveMore');
 const landscape=matchMedia('(orientation: landscape)');
 let queued=false;

 window.LapanNavLayout={cameraOffset(mapBox){
  if(!document.body.classList.contains('guiding'))return null;
  const footerBox=footer.getBoundingClientRect();
  if(!landscape.matches){
   const preferredY=mapBox.top+mapBox.height*.8;
   // Leave room for the pointer and its halo above the arrival card.
   const pointerY=footerBox.height?Math.min(preferredY,footerBox.top-44):preferredY;
   return [0,pointerY-mapBox.top-mapBox.height/2];
  }
  const left=Math.max(footerBox.right,turn.getBoundingClientRect().right,mapBox.left);
  const railBox=rail.getBoundingClientRect(),controlsBox=controls.getBoundingClientRect();
  const right=Math.min(mapBox.right,controlsBox.width?controlsBox.left-8:mapBox.right-16,
   railBox.width&&!rail.hasAttribute('data-no-room')?railBox.left-8:mapBox.right);
  if(right<=left)return null;
  return [(left+right)/2-mapBox.left-mapBox.width/2,mapBox.height*.14];
 }};

 function setSize(name,value){
  const px=Math.ceil(value)+'px';
  if(root.style.getPropertyValue(name)!==px)root.style.setProperty(name,px);
 }

 function measure(){
  queued=false;
  if(build)setSize('--nav-build-height',build.getBoundingClientRect().height);
  const f=footer.getBoundingClientRect(),t=turn.getBoundingClientRect(),r=rail.getBoundingClientRect();
  if(f.height>0)setSize('--nav-footer-height',f.height);
  if(t.height>0&&f.height>0&&Number.isFinite(f.top)&&document.body.classList.contains('guiding')){
   const free=Math.max(0,f.top-(Number.isFinite(t.top)?t.top:t.bottom-t.height)-10);
   setSize('--nav-card-max',free);
   turn.toggleAttribute?.('data-compact',free<190);
  }
  if(t.height>0){
   setSize('--nav-turn-bottom',t.bottom);
   // Landscape uses the space beside the left-side instruction/arrival cards.
   setSize('--nav-feedback-top',Math.max(0,t.bottom-t.height));
   setSize('--nav-feedback-side-left',Math.max(t.right,f.right)+12);
  }
  if(!r.width)return;
  const intersectsX=card=>card.width>0&&card.left<r.right+12&&card.right>r.left-12;
  const touchesTurn=intersectsX(t),touchesTrip=intersectsX(f);
  const height=root.clientHeight;
  const top=touchesTurn?Math.max(0,t.bottom+20):0;
  const bottom=touchesTrip?Math.max(0,height-f.top+20):0;
  setSize('--rail-card-top',top);
  setSize('--rail-card-bottom',bottom);
  setSize('--rail-label-width',r.width);
  const trayBox=tray?.getBoundingClientRect();
  const trayInLane=trayBox&&intersectsX(trayBox)&&trayBox.height>0;
  const freeHeight=height-Math.max(top,landscape.matches?48:0)-Math.max(bottom,landscape.matches?84:0);
  rail.toggleAttribute('data-no-room',freeHeight<56||trayInLane);
 }

 function schedule(){
  if(!queued){queued=true;requestAnimationFrame(measure)}
 }

 if('ResizeObserver'in window){
  const observer=new ResizeObserver(schedule);
  for(const node of [footer,turn,distance,build].filter(Boolean))observer.observe(node);
 }else{
  const observer=new MutationObserver(schedule);
  for(const node of [footer,turn,distance,build].filter(Boolean))observer.observe(node,{childList:true,subtree:true,characterData:true});
 }
 function settle(){
  schedule();
  clearTimeout(settle.timer);
  settle.timer=setTimeout(schedule,250);
 }
 // Never let a gesture started on the old layout activate a control in the new one.
 let rotation=0,tap=null;
 function startRotation(){
  if(document.body.classList.contains('guiding')){
   rotation++;
   const report=document.getElementById('reportDialog');
   if(report?.open)report.close();
  }
  settle();
 }
 const controlAt=target=>target?.closest?.('button, a[href], input, select, textarea, label, summary, [role="button"]');
 window.addEventListener('pointerdown',event=>{
  if(!event.isPrimary)return;
  tap=null;
  if(!document.body.classList.contains('guiding')||event.pointerType==='mouse')return;
  tap={id:event.pointerId,rotation,control:controlAt(event.target)};
 },true);
 window.addEventListener('pointercancel',event=>{
  if(tap?.id===event.pointerId)tap=null;
 },true);
 window.addEventListener('click',event=>{
  if(!rotation||!document.body.classList.contains('guiding')||event.detail===0||event.pointerType==='mouse')return;
  const hit=controlAt(document.elementFromPoint(event.clientX,event.clientY));
  const target=controlAt(event.target);
  const started=tap;
  tap=null;
  if((target||hit)&&(target!==hit||started?.rotation!==rotation||started.control!==target)){
   event.preventDefault();
   event.stopImmediatePropagation();
  }
 },true);
 landscape.addEventListener?.('change',startRotation);
 window.addEventListener('orientationchange',startRotation);
 window.addEventListener('resize',settle);
 window.visualViewport?.addEventListener('resize',schedule);
 window.visualViewport?.addEventListener('scroll',schedule);
 // Keep controls outside the map and in the same document layer during rotations.
 let guidingBefore=false;
 const guidance=new MutationObserver(()=>{
  const guiding=document.body.classList.contains('guiding');
  if(guiding!==guidingBefore){
   guidingBefore=guiding;
   for(const {node,home,next} of guiding?overlays:overlays.slice().reverse()){
    const parent=guiding?(node===rail?document.body:hud):home;
    if(node.parentNode!==parent)parent.insertBefore(node,!guiding&&next?.parentNode===home?next:null);
   }
  }
  schedule();
 });
 guidance.observe(document.body,{attributes:true,attributeFilter:['class']});
 const visibility=new MutationObserver(schedule);
 visibility.observe(rail,{attributes:true,attributeFilter:['hidden']});
 schedule();
})();
