(function(root){
// Reserve the marker's screen rectangle plus clearance for the arrow stroke.
function overlapsArrow({x,y},lines,head=[]){
 if(head.length){
  let inside=false;
  for(let i=1;i<head.length;i++){
   const a=head[i-1],b=head[i];
   if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  if(inside)return true;
 }
 return lines.some(line=>line.some((a,i)=>{
  if(!i)return false;
  const b=line[i-1],dx=b.x-a.x,dy=b.y-a.y;
  let start=0,end=1;
  for(const [from,delta,min,max] of [[a.x,dx,x-13,x+13],[a.y,dy,y-19,y+19]]){
   if(!delta){if(from<min||from>max)return false;continue}
   const t=(min-from)/delta,u=(max-from)/delta;
   start=Math.max(start,Math.min(t,u));
   end=Math.min(end,Math.max(t,u));
   if(start>end)return false;
  }
  return true;
 }));
}
if(typeof module==='object')module.exports=overlapsArrow;
if(!root?.document)return;
const svg='<svg viewBox="0 0 18 30" width="16" height="27" role="img" aria-label="Mapped traffic light; live colour unavailable"><rect x="1" y="1" width="16" height="28" rx="5" fill="#253340" stroke="#fff" stroke-width="2"/><circle cx="9" cy="7" r="3" fill="#bbc6ce"/><circle cx="9" cy="15" r="3" fill="#bbc6ce"/><circle cx="9" cy="23" r="3" fill="#bbc6ce"/></svg>';
let points=[],loaded=false,enabled=true,leaf=null,gl=null,lmarks=new Map(),gmarks=new Map();const $=id=>document.getElementById(id);try{enabled=localStorage.getItem('lapan-signals')!=='off'}catch{}
function clear(markers,remove){for(const marker of markers.values())remove(marker);markers.clear()}
function view(map){if(!enabled||!loaded||map.getZoom()<15)return [];const b=map.getBounds(),west=b.getWest(),east=b.getEast(),south=b.getSouth(),north=b.getNorth(),c=map.getCenter(),lat=c.lat,lon=c.lng;return points.map((p,i)=>({p,i})).filter(({p})=>p[0]>=west&&p[0]<=east&&p[1]>=south&&p[1]<=north).sort((a,b)=>(a.p[0]-lon)**2+(a.p[1]-lat)**2-((b.p[0]-lon)**2+(b.p[1]-lat)**2)).slice(0,120)}
function drawLeaf(){if(!leaf)return;const visible=view(leaf),ids=new Set(visible.map(x=>x.i));for(const [i,m]of lmarks)if(!ids.has(i)){leaf.removeLayer(m);lmarks.delete(i)}for(const {i,p}of visible)if(!lmarks.has(i)){const marker=L.marker([p[1],p[0]],{icon:L.divIcon({className:'signal-marker',html:svg,iconSize:[16,27],iconAnchor:[8,14]}),keyboard:false,title:'Traffic light location · live colour unavailable'}).addTo(leaf);lmarks.set(i,marker)}scheduleTurnVisibility()}
function drawGL(){if(!gl)return;const visible=view(gl),ids=new Set(visible.map(x=>x.i));for(const [i,m]of gmarks)if(!ids.has(i)){m.remove();gmarks.delete(i)}for(const {i,p}of visible)if(!gmarks.has(i)){const element=document.createElement('div');element.className='signal-marker';element.innerHTML=svg;element.title='Traffic light location · live colour unavailable';const marker=new maplibregl.Marker({element,anchor:'center'}).setLngLat(p).addTo(gl);gmarks.set(i,marker)}scheduleTurnVisibility()}
let arrowLines=[],arrowHead=[],visibilityFrame=null;
function updateVisibility(map,markers,project){
 if(!map||!markers.size)return;
 const screenLines=arrowLines.map(line=>line.map(project));
 const screenHead=arrowHead.length?screenLines.at(-1):[];
 for(const [i,marker] of markers){
  const element=marker.getElement();
  if(element)element.classList.toggle('signal-clear-turn',!!screenLines.length&&overlapsArrow(project(points[i]),screenLines,screenHead));
 }
}
function updateTurnVisibility(){
 visibilityFrame=null;
 updateVisibility(leaf,lmarks,([lng,lat])=>leaf.latLngToContainerPoint([lat,lng]));
 updateVisibility(gl,gmarks,point=>gl.project(point));
}
function scheduleTurnVisibility(){
 if(visibilityFrame===null&&arrowLines.length)visibilityFrame=root.requestAnimationFrame(updateTurnVisibility);
}
function refresh(){drawLeaf();drawGL();scheduleTurnVisibility()}
root.LapanSignals={attachLeaflet(map){leaf=map;map.on('moveend zoomend',drawLeaf);map.on('move zoom resize',scheduleTurnVisibility);drawLeaf()},attachGL(map){if(gl!==map){clear(gmarks,m=>m.remove());gl=map;map.on('moveend',drawGL);map.on('move',scheduleTurnVisibility);map.on('resize',scheduleTurnVisibility)}drawGL()},
 setTurnArrow(data){
  if(!data&&!arrowLines.length)return;
  arrowLines=data?.features.filter(feature=>feature.geometry.type==='LineString').map(feature=>feature.geometry.coordinates)||[];
  arrowHead=data?.features.find(feature=>feature.geometry.type==='Polygon')?.geometry.coordinates[0]||[];
  if(arrowHead.length)arrowLines.push(arrowHead);
  if(visibilityFrame!==null)root.cancelAnimationFrame(visibilityFrame);
  updateTurnVisibility();
 },refresh};
$('showSignals').checked=enabled;$('showSignals').onchange=()=>{enabled=$('showSignals').checked;try{localStorage.setItem('lapan-signals',enabled?'on':'off')}catch{}refresh()};
// Approximate marker positions from the annotated junction screenshot, in [longitude, latitude].
const delimaSignalPositions=[
 [101.45080,2.97485], // Northwest
 [101.45092,2.97486], // Northeast
 [101.45081,2.97468], // Southwest
];
// Jalan Pandamaran / Jalan Johan Setia at Jalan Bayu Laut, Kota Bayuemas.
const bayuLautSignalPositions=[
 [101.45077,2.97919], // Northwest
 [101.45090,2.97919], // Northeast
 [101.45077,2.97907], // Southwest
 [101.45090,2.97907], // Southeast
];
// Two rows on the divided approach south of Jalan Pandamaran, per the annotated map.
const bayuLautApproachSignalPositions=[
 [101.45078,2.97770], // Upper row, west carriageway
 [101.45090,2.97770], // Upper row, east carriageway
 [101.45078,2.97738], // Lower row, west carriageway
 [101.45090,2.97738], // Lower row, east carriageway
];
function signalPositions(points){
 // Replace any bundled marker in the junction footprint, including the old central pin.
 const otherSignals=points.filter(([lng,lat])=>!(
  (lng>=101.45068&&lng<=101.45106&&lat>=2.97465&&lat<=2.97490)||
  (lng>=101.45068&&lng<=101.45100&&lat>=2.97903&&lat<=2.97938)
 ));
 return [...otherSignals,...delimaSignalPositions,...bayuLautSignalPositions,...bayuLautApproachSignalPositions];
}
fetch('/signals.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{points=signalPositions(d.points);loaded=true;$('signalInfo').textContent='Mapped locations only · zoom in to see icons. No live red/green status. Data: '+(d.dataThrough||'date unavailable').slice(0,10)+'. Coverage may be incomplete.';refresh()}).catch(()=>{$('signalInfo').textContent='Traffic-light locations could not load. Refresh to retry.'});
})(typeof window==='object'?window:globalThis);
