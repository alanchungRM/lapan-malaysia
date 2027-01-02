// Temporary, owner-reported junction avoidance. This is not a country-wide closure feed.
(function(root){
// Manual entries use {id, name, reason, addedAt, west, south, east, north}.
const areas=[
 {id:'bayu-impian-28-westbound-median',name:'Persiaran Bayu Impian / Bayu Impian 30 median',
  reason:'Reported westbound right turn across divider into residential road is not available',addedAt:'2026-12-26',
  // The provider's false crossover crosses the median here. The mapped
  // westbound and eastbound through lanes (OSM 1382205631 / 1079112147)
  // and the eastbound residential entrance (855581271) stay outside.
  west:101.44565,south:2.974418,east:101.44569,north:2.974446},
 {id:'bayu-impian-28-closed-access',name:'Jalan Bayu Impian 28 residential entrance',
  reason:'Reported closed to public traffic',addedAt:'2026-12-03',
  // Cover the access fork north of the main road and south of 28E.
  west:101.44869,south:2.97483,east:101.44884,north:2.97499},
 {id:'delima-bayu-impian-east-access-divider',name:'Persiaran Delima / Bayu Impian east access',
  reason:'Reported physical divider blocks right turn across the median',addedAt:'2026-11-14',
  // Between the two carriageways. Keep the mapped left exit and entrance north of the divider open.
  west:101.45534,south:2.974705,east:101.45559,north:2.974754}
];
// Liang–Barsky segment clipping catches crossings even with no vertex inside the box.
function intersects(a,b,r){let lo=0,hi=1;const dx=b[0]-a[0],dy=b[1]-a[1];for(const [p,q] of [[-dx,a[0]-r.west],[dx,r.east-a[0]],[-dy,a[1]-r.south],[dy,r.north-a[1]]]){if(p===0){if(q<0)return false;continue}const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return false}return true}
// Reported northbound through restriction at Persiaran Delima 3.
// Track the same continuous approach through the junction so a legal
// turn followed by a return from another arm remains available.
const delimaThrough={west:101.45067,east:101.45091,south:2.97466,north:2.97493};
function blockedDelimaThrough(coords){
 const {west,east,south,north}=delimaThrough;
 const inLane=lon=>lon>=west&&lon<=east;
 let approaching=false;
 for(let i=1;i<coords.length;i++){
  const [lon,lat]=coords[i-1], [nextLon,nextLat]=coords[i];
  const longitudeAt=y=>lon+(nextLon-lon)*(y-lat)/(nextLat-lat);
  if(lat<=south&&nextLat>south)approaching=inLane(longitudeAt(south));
  if(approaching&&lat<north&&nextLat>=north&&inLane(longitudeAt(north)))return true;
  if(nextLat<=south||nextLat>=north||!inLane(nextLon))approaching=false;
 }
 return false;
}
// Owner-confirmed southbound approach from Persiaran Bayu Impian 2:
 // left (east) only. Match ordered approach/exit gates, not an all-road closure.
 function blockedDelimaSouthbound(coords){
  let entered=false;
  for(let i=1;i<coords.length;i++){
   const [x,y]=coords[i-1],[nx,ny]=coords[i],events=[];
   const horizontal=(lat,min,max,down,type)=>{
    if(down?y>=lat&&ny<lat:y<lat&&ny>=lat){
     const t=(lat-y)/(ny-y),lon=x+t*(nx-x);
     if(lon>=min&&lon<=max)events.push({t,type});
    }
   };
   const vertical=(lon,min,max,right,type)=>{
    if(right?x<lon&&nx>=lon:x>=lon&&nx<lon){
     const t=(lon-x)/(nx-x),lat=y+t*(ny-y);
     if(lat>=min&&lat<=max)events.push({t,type});
    }
   };
   horizontal(2.97496,101.45082,101.45098,true,'enter');
   // A route can start close to the signal while recalculating.
   if(i===1&&x>=101.45083&&x<=101.45098&&y>=2.97492&&y<2.97496&&ny<y)entered=true;
   horizontal(2.97460,101.45067,101.45109,true,'blocked');
   vertical(101.45065,2.97460,2.97493,false,'blocked');
   horizontal(2.97496,101.45068,101.45083,false,'blocked');
   vertical(101.45110,2.97460,2.97500,true,'exit');
   for(const {type} of events.sort((a,b)=>a.t-b.t)){
    if(type==='enter')entered=true;
    else if(entered&&type==='blocked')return true;
    else if(type==='exit')entered=false;
   }
   // Don't carry an entry flag across unrelated streets or a later junction.
   if(nx<101.45060||nx>101.45112||ny<2.97457||ny>2.97501)entered=false;
  }
  return false;
 }
 // Catch a sparsely sampled variation of the same westbound-to-residential
// crossing even when the provider skips the tiny median rectangle.
// A legal approach via the roundabout is much longer and cannot match.
function blockedBayuWestEntry(coords){
 let approachedAt=null,travel=0;
 for(let i=1;i<coords.length;i++){
  const [x,y]=coords[i-1],[nx,ny]=coords[i];
  const metres=Math.hypot(nx-x,ny-y)*111320;
  if(x>=101.44595&&nx<101.44595){
   const t=(101.44595-x)/(nx-x),lat=y+t*(ny-y);
   if(lat>=2.97446&&lat<=2.97457)approachedAt=travel+t*metres;
  }
  if(approachedAt!==null&&y<2.97470&&ny>=2.97470){
   const t=(2.97470-y)/(ny-y),lon=x+t*(nx-x);
   if(lon>=101.44553&&lon<=101.44571&&travel+t*metres-approachedAt<=100)return true;
  }
  travel+=metres;
  if(approachedAt!==null&&travel-approachedAt>100)approachedAt=null;
 }
 return false;
}
// An upstream retry can avoid the northbound exit locally. Apply this only
// after the directional check, since other approaches can use that exit.
// Retry polygon just past the southbound left slip-road divergence, avoiding the mapped left lane.
const delimaSouthRetryArea={west:101.45084,east:101.45090,south:2.974815,north:2.974855};
const delimaRetryArea={west:101.45072,east:101.45085,south:2.97492,north:2.97498};
function rectangle({west,south,east,north}){
 return {southWestCorner:{latitude:south,longitude:west},northEastCorner:{latitude:north,longitude:east}};
}
function blocked(coords){
 if(!Array.isArray(coords))return false;
 return blockedDelimaThrough(coords)||blockedDelimaSouthbound(coords)||blockedBayuWestEntry(coords)||areas.some(r=>coords.some((p,i)=>i>0&&intersects(coords[i-1],p,r)));
}
function avoidAreas(retryDelima=false,retrySouth=false){
 return {rectangles:[...areas,...(retryDelima?[delimaRetryArea]:[]),...(retrySouth?[delimaSouthRetryArea]:[])].map(rectangle)};
}
function list(){return areas.map(r=>({...r}))}
root.LapanRoadRestrictions={blocked,blockedDelimaThrough,blockedDelimaSouthbound,avoidAreas,list,delimaRetryArea,delimaSouthRetryArea};
if(typeof module==='object')module.exports=root.LapanRoadRestrictions;
})(globalThis);
