(()=>{
 const root=document.documentElement,footer=document.getElementById('navBar'),turn=document.getElementById('navpanel');
 const rail=document.getElementById('routeRail'),distance=rail.querySelector('.rail-distance');
 const controls=document.getElementById('driveControls');
 const hud=document.getElementById('driveHud');
 const build=document.querySelector?.('.staging-build');
 const warnings=document.getElementById('navWarnings'),dismiss=document.getElementById('dismissDriveWarning');
 const warningHome=warnings?.parentNode,warningNext=warnings?.nextSibling;
 const reportAsk=document.getElementById('reportAsk');
 const junction=document.getElementById('junctionPreview'),junctionHome=junction?.parentNode,junctionNext=junction?.nextSibling;
 const speedChip=controls?.querySelector?.('.speed-chip'),limitChip=controls?.querySelector?.('.limit-sign');
 const warningRows=['hazardWarning','cameraWarning','reportWarning','limitWarning'].map(id=>document.getElementById(id)).filter(Boolean);
 const webDisplay=!/LapanMy-Android(?:Auto)?\//.test(window.navigator?.userAgent||'');
 const dismissed=new Map();
 // Distance/age/speed updates describe the same ongoing alert, not a new one.
 const warningKey=node=>node.textContent.trim().replace(/\s*·\s*(?:just now|sebentar tadi|\d+\s*(?:min|h|jam|minit)\s*(?:ago|lalu))$/i,'').replace(/\d+(?:[.,]\d+)?\s*(?:km\/h|km|m|metres?|meters?|minutes?|mins?|hours?|h|saat|min|s)\b/gi,'#');
 const available=node=>!node.hidden&&!node.classList.contains('hidden')&&!!node.textContent.trim();
 function refreshWarnings(){
  if(!warnings||!webDisplay)return;
  const guiding=document.body.classList.contains('guiding');
  const detached=guiding&&landscape.matches;
  if(!guiding)dismissed.clear();
  for(const node of warningRows){
   if(!available(node)||dismissed.get(node)!==warningKey(node))dismissed.delete(node);
   node.toggleAttribute('data-warning-dismissed',detached&&dismissed.has(node));
  }
  const parent=detached?hud:warningHome;
  if(warnings.parentNode!==parent)parent.insertBefore(warnings,!detached&&warningNext?.parentNode===parent?warningNext:null);
  warnings.toggleAttribute('data-landscape-warning',detached);
  warnings.toggleAttribute('data-warning-visible',detached&&warningRows.some(node=>available(node)&&!dismissed.has(node)));
  if(dismiss)dismiss.hidden=!detached||!warnings.hasAttribute('data-warning-visible');
 }
 if(warnings&&webDisplay){
  dismiss?.addEventListener('click',()=>{
   const node=warningRows.find(node=>available(node)&&!dismissed.has(node));
   if(node){dismissed.set(node,warningKey(node));refreshWarnings();schedule()}
  });
  const warningObserver=new MutationObserver(()=>{refreshWarnings();schedule()});
  for(const node of warningRows)warningObserver.observe(node,{attributes:true,attributeFilter:['class','hidden'],childList:true,characterData:true,subtree:true});
 }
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

 // A single live card moves between its original portrait position and the
 // independent right-side HUD. No clones, duplicated event handlers or GPS state.
 function mountJunction(){
  if(!junction||!junctionHome||!webDisplay)return;
  const detach=document.body.classList.contains('guiding')&&landscape.matches;
  const parent=detach?hud:junctionHome;
  if(junction.parentNode!==parent){
   junction.toggleAttribute('data-landscape-junction',detach);
   junction.toggleAttribute('data-landscape-no-room',detach);
   parent.insertBefore(junction,!detach&&junctionNext?.parentNode===parent?junctionNext:null);
  }
  if(!detach){junction.removeAttribute('data-landscape-no-room');junction.removeAttribute('data-landscape-junction')}
 }
 function measureJunction(t,f,r){
  if(!junction?.hasAttribute('data-landscape-junction'))return;
  const width=root.clientWidth,height=root.clientHeight,top=Math.max(10,t.top||0);
  const leftLimit=Math.max(t.right,f.right)+12;
  const c=controls.getBoundingClientRect();
  // Preserve the rail, driving actions and a visible central map lane. Controls
  // lower on a phone may extend beneath the card; account for their actual boxes.
  let right=width-12;
  if(r.width>0&&!rail.hidden&&!rail.hasAttribute('data-no-room'))right=Math.min(right,r.left-10);
  if(c.width>0&&c.left>=leftLimit&&c.top<top+154)right=Math.min(right,c.left-10);
  // Above the lower speed/limit chips and controls; leave the centre/bottom
  // road and pointer visible even on a short landscape viewport.
  const credit=document.querySelector?.('#driveMap .maplibregl-ctrl-bottom-right')?.getBoundingClientRect?.();
  // Preserve the attribution control; open credits also suppress the preview in CSS.
  if(credit?.width>0&&credit.height>0&&credit.left>=leftLimit&&credit.bottom>top&&credit.top<top+160)right=Math.min(right,credit.left-8);
  const available=right-leftLimit,keepGap=Math.min(84,Math.max(0,available-218));
  const panelWidth=Math.min(330,available-keepGap);
  const panelLeft=right-panelWidth;
  let bottom=Math.min(height-12,height*.70);
  for(const node of [controls,speedChip,limitChip]){
   const b=node?.getBoundingClientRect?.();
   if(b?.width>0&&b.height>0&&b.right>panelLeft&&b.left<right&&b.bottom>top)bottom=Math.min(bottom,b.top-8);
  }
  const finalWidth=panelWidth;
  const usable=Number.isFinite(finalWidth)&&Number.isFinite(bottom)&&finalWidth>=218&&bottom-top>=158;
  junction.toggleAttribute('data-landscape-no-room',!usable);
  if(usable){
   setSize('--junction-landscape-left',right-finalWidth);
   setSize('--junction-landscape-top',top);
   setSize('--junction-landscape-width',finalWidth);
   setSize('--junction-landscape-height',bottom-top);
  }
 }

 function measure(){
  queued=false;
  refreshWarnings();
  mountJunction();
  if(build)setSize('--nav-build-height',build.getBoundingClientRect().height);
  const f=footer.getBoundingClientRect(),t=turn.getBoundingClientRect(),r=rail.getBoundingClientRect();
  if(f.height>0)setSize('--nav-footer-height',f.height);
  if(t.height>0&&f.height>0&&Number.isFinite(f.top)&&document.body.classList.contains('guiding')){
   const free=Math.max(0,f.top-(Number.isFinite(t.top)?t.top:t.bottom-t.height)-10);
   setSize('--nav-card-max',free);
   turn.toggleAttribute?.('data-compact',free<190);
   // Reserve space for the full instruction and trip card. Measure the
   // existing content without the optional preview to prevent layout loops.
   if(junction&&junction.parentNode===turn&&Number.isFinite(turn.scrollHeight)){
    const base=Math.max(0,turn.scrollHeight-(junction.offsetHeight||0));
    turn.toggleAttribute?.('data-junction-no-room',free-base<235);
   }

  }
  if(t.height>0){
   setSize('--nav-turn-bottom',t.bottom);
   // Landscape uses the space beside the left-side instruction/arrival cards.
   setSize('--nav-feedback-top',Math.max(0,t.bottom-t.height));
   setSize('--nav-feedback-side-left',Math.max(t.right,f.right)+12);
  }
  // Measure before placing the warning, reserve the bottom controls and any
  // confirmation prompt, and keep the attribution and route rail separate.
  if(warnings?.hasAttribute('data-landscape-warning')){
   const c=controls.getBoundingClientRect(),a=reportAsk?.getBoundingClientRect();
   const trayBox=tray?.getBoundingClientRect();
   const boundary=Math.min(root.clientHeight-12,c.height&&c.top>40?c.top-8:root.clientHeight-12,
    a?.height&&a.top>40?a.top-8:root.clientHeight-12,
    trayBox?.height&&trayBox.top>40?trayBox.top-8:root.clientHeight-12);
   setSize('--landscape-warning-left',Math.max(t.right,f.right)+10);
   // A short viewport can scroll exceptionally long text, rather than clip it.
   setSize('--landscape-warning-max',Math.max(58,boundary-Math.max(36,t.top||0)-4));
   const w=warnings.getBoundingClientRect();
   setSize('--landscape-warning-bottom',w.height?w.bottom+8:0);
  }else setSize('--landscape-warning-bottom',0);
  measureJunction(t,f,r);
  if(!r.width)return;
  const intersectsX=card=>card.width>0&&card.left<r.right+12&&card.right>r.left-12;
  const touchesTurn=intersectsX(t),touchesTrip=intersectsX(f);
  const height=root.clientHeight;
  const warningBox=warnings?.hasAttribute('data-landscape-warning')?warnings.getBoundingClientRect():null;
  const top=Math.max(touchesTurn?Math.max(0,t.bottom+20):0,warningBox?.height&&intersectsX(warningBox)?warningBox.bottom+12:0);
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
  for(const node of [footer,turn,distance,build,warnings,controls,reportAsk,tray,junction,speedChip,limitChip].filter(Boolean))observer.observe(node);
 }else{
  const observer=new MutationObserver(schedule);
  for(const node of [footer,turn,distance,build,warnings,controls,reportAsk,tray,junction,speedChip,limitChip].filter(Boolean))observer.observe(node,{childList:true,subtree:true,characterData:true});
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
 visibility.observe(rail,{attributes:true,attributeFilter:['hidden','data-no-room']});
 if(junction)visibility.observe(junction,{attributes:true,attributeFilter:['hidden']});
 schedule();
})();
