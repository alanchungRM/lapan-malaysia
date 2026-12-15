// Temporary, owner-reported junction avoidance. This is not a country-wide closure feed.
(function(root){
// Manual entries use {id, name, reason, addedAt, west, south, east, north}.
const areas=[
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
// An upstream retry can avoid the northbound exit locally. Apply this only
// after the directional check, since other approaches can use that exit.
const delimaRetryArea={west:101.45072,east:101.45085,south:2.97492,north:2.97498};
function rectangle({west,south,east,north}){
 return {southWestCorner:{latitude:south,longitude:west},northEastCorner:{latitude:north,longitude:east}};
}
function blocked(coords){
 if(!Array.isArray(coords))return false;
 return blockedDelimaThrough(coords)||areas.some(r=>coords.some((p,i)=>i>0&&intersects(coords[i-1],p,r)));
}
function avoidAreas(retryDelima=false){
 return {rectangles:(retryDelima?[...areas,delimaRetryArea]:areas).map(rectangle)};
}
function list(){return areas.map(r=>({...r}))}
root.LapanRoadRestrictions={blocked,blockedDelimaThrough,avoidAreas,list,delimaRetryArea};
if(typeof module==='object')module.exports=root.LapanRoadRestrictions;
})(globalThis);
