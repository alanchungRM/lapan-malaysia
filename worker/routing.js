function routeTrafficSections(route,points){
 const result=[];let budget=20000;
 for(const s of (Array.isArray(route.sections)?route.sections:[]).slice(0,2000)){
  const a=s.startPointIndex,b=s.endPointIndex;
  if(s.sectionType!=='TRAFFIC'||s.simpleCategory!=='JAM'||![a,b].every(Number.isInteger)||a<0||b>=points.length||b<=a)continue;
  const severity=s.magnitudeOfDelay===3?'heavy':[1,2].includes(s.magnitudeOfDelay)?'moderate':null;
  if(!severity)continue;
  const coordinates=points.slice(a,b+1);
  if(coordinates.length>budget||!coordinates.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=99&&p[0]<=120&&p[1]>=.8&&p[1]<=7.6))continue;
  budget-=coordinates.length;result.push({severity,geometry:{type:'LineString',coordinates}});
 }
 return result;
}
let routeProviderPauseUntil=0;
let alternateRoutePauseUntil=0;
function tomTomRetrySeconds(response){
 return Math.max(30,Math.min(300,Number(response.headers.get('Retry-After'))||60));
}
// Server-only live route planning. Keys never enter response payloads.
const liveRoutePending=new Map(),liveRouteCache=new Map(),liveRouteClients=new Map();let liveRouteInFlight=0;
const routePoint=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=99&&p[0]<=120&&p[1]>=.8&&p[1]<=7.6;
const routeText=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,600):'';
// OSM way 762748956 connects these one-way carriageways at the confirmed opening.
const bayuWest=[101.4507836,2.9773533],bayuEast=[101.4508994,2.9773543];
const bayuMetres=(a,b)=>111320*Math.hypot((a[0]-b[0])*.99865,a[1]-b[1]);
// Keep the southeast approach on Persiaran Bayu Impian / KS9 and use its
// first roundabout exit towards Persiaran Delima (OSM ways 276159193,
// 1079112148, 1079112147 and 1283213593).
const bayuRoundaboutPath=[
 [101.4426218,2.9729029],[101.4426665,2.9728392],[101.4427291,2.9727523],
 [101.4428002,2.9727615],[101.4428707,2.9727492],[101.4429344,2.9727164],
 [101.4430184,2.9727396],[101.4431077,2.9727683],[101.4452767,2.9742145],
 [101.4456732,2.9744767],[101.4457944,2.9745467],[101.4458632,2.9745785],
 [101.4460147,2.974632]
];
function useBayuDamaiRoundabout(route,destination){
 const [lon,lat]=destination;
 if(lon<101.444||lon>101.4512||lat<2.968||lat>2.97465||route.legs.length!==1)return route;
 const leg=route.legs[0],instructions=route.guidance.instructions;
 const coords=leg.points.map(p=>[p.longitude,p.latitude]);
 const near=(instruction,target,radius)=>instruction&&bayuMetres(coords[instruction.pointIndex],target)<radius;
 // Match the reported left, right, left shortcut and its eastbound rejoin.
 const at=instructions.findIndex((step,i)=>step.maneuver==='TURN_LEFT'&&near(step,[101.44152,2.97472],14)&&
  instructions[i+1]?.maneuver==='TURN_RIGHT'&&near(instructions[i+1],[101.44440,2.97659],20)&&
  instructions[i+2]?.maneuver==='TURN_LEFT'&&near(instructions[i+2],[101.44573,2.97455],18)&&
  coords[step.pointIndex-1]?.[1]>coords[step.pointIndex][1]);
 const exit=instructions[at+2],next=instructions[at+3];
 if(at<0||!next)return route;
 const turn=instructions[at],first=turn.pointIndex;
 const join=coords.findIndex((point,i)=>i>exit.pointIndex&&i<next.pointIndex&&
  point[0]>=101.44612&&point[0]<=101.44642&&Math.abs(point[1]-2.97473)<.00009);
 if(join<0)return route;
 const sections=route.sections||[];
 if(sections.some(section=>section.endPointIndex>first&&section.startPointIndex<join&&
  (section.sectionType==='TOLL'||section.simpleCategory==='ROAD_CLOSURE')))return route;
 const metres=points=>points.reduce((sum,point,i)=>sum+(i?bayuMetres(points[i-1],point):0),0);
 const legLength=metres(coords.slice(exit.pointIndex,next.pointIndex+1));
 if(!legLength)return route;
 const progress=metres(coords.slice(exit.pointIndex,join+1))/legLength;
 const oldDistance=exit.routeOffsetInMeters+progress*(next.routeOffsetInMeters-exit.routeOffsetInMeters)-turn.routeOffsetInMeters;
 const oldTime=exit.travelTimeInSeconds+progress*(next.travelTimeInSeconds-exit.travelTimeInSeconds)-turn.travelTimeInSeconds;
 const newDistance=metres([coords[first],...bayuRoundaboutPath,coords[join]]);
 if(oldDistance<=0||oldTime<=0)return route;
 const distanceDelta=Math.round(newDistance-oldDistance),timeDelta=Math.round(oldTime*(newDistance/oldDistance-1));
 const point=([longitude,latitude])=>({longitude,latitude});
 const circle=bayuRoundaboutPath[2],toCircle=metres([coords[first],...bayuRoundaboutPath.slice(0,3)]);
 const points=[...leg.points.slice(0,first+1),...bayuRoundaboutPath.map(point)];
 const shift=points.length-join;
 return {...route,bayuRoundabout:true,legs:[{...leg,points:[...points,...leg.points.slice(join)]}],
  summary:{...route.summary,lengthInMeters:route.summary.lengthInMeters+distanceDelta,
   travelTimeInSeconds:route.summary.travelTimeInSeconds+timeDelta,trafficDelayInSeconds:null},
  guidance:{...route.guidance,instructions:[
   ...instructions.slice(0,at),
   {pointIndex:first+3,point:point(circle),maneuver:'ROUNDABOUT',roundaboutExitNumber:1,
    routeOffsetInMeters:turn.routeOffsetInMeters+Math.round(toCircle),
    travelTimeInSeconds:turn.travelTimeInSeconds+Math.round(oldTime*toCircle/oldDistance)},
   ...instructions.slice(at+3).map(step=>({...step,pointIndex:step.pointIndex+shift,
    routeOffsetInMeters:step.routeOffsetInMeters+distanceDelta,travelTimeInSeconds:step.travelTimeInSeconds+timeDelta}))
  ]},
  sections:sections.filter(section=>section.endPointIndex<=first||section.startPointIndex>=join)
   .map(section=>section.startPointIndex>=join?{...section,startPointIndex:section.startPointIndex+shift,
    endPointIndex:section.endPointIndex+shift}:section)
 };
}
function applyBayuCrossover(route){
 const leg=route.legs?.[0],instructions=route.guidance?.instructions;
 if(route.legs?.length!==1||!Array.isArray(instructions)||!Array.isArray(leg.points))return route;
 const points=leg.points.map(p=>[p.longitude,p.latitude]);
 const gate=2.97732;
 const startLatitude=points[0]?.[1];
 const entryLatitude=startLatitude>=gate&&startLatitude<bayuWest[1]&&
  Math.abs(points[0][0]-bayuWest[0])<.00007?Math.min(bayuWest[1],startLatitude+.000001):gate;
 let entry=null,exit=null;
 for(let i=1;i<points.length;i++){
  const [a,b]=[points[i-1],points[i]];
  const northbound=b[1]>a[1],target=northbound?bayuWest:bayuEast;
  const latitude=northbound?entryLatitude:gate;
  if(northbound?!(a[1]<latitude&&b[1]>=latitude):!(a[1]>=latitude&&b[1]<latitude))continue;
  const fraction=(latitude-a[1])/(b[1]-a[1]);
  const crossing=[a[0]+(b[0]-a[0])*fraction,latitude];
  if(Math.abs(crossing[0]-target[0])>.00007)continue;
  if(northbound)entry={index:i,fraction,crossing};
  else if(entry){exit={index:i,fraction,crossing};break;}
 }
 if(!entry||!exit)return route;
 const first=entry.index,last=exit.index;
 const within=i=>i.pointIndex>=first&&i.pointIndex<last;
 const replaced=instructions.filter(within);
 const providerUTurn=replaced.some(i=>i.maneuver==='MAKE_UTURN');
 // TomTom can also cross the median, then loop around the adjacent streets.
 const firstTurn=replaced[0],lastTurn=replaced.at(-1);
 const crossesMedian=firstTurn?.maneuver==='TURN_RIGHT'&&lastTurn?.maneuver==='TURN_LEFT'&&
  bayuMetres(points[firstTurn.pointIndex],bayuWest)<=8&&
  Math.abs(points[lastTurn.pointIndex][0]-bayuEast[0])<=.00007&&
  points.slice(first,last).every(([lon,lat])=>lon>=101.45069&&lon<=101.45200&&lat>=gate&&lat<=2.97890);
 if((!providerUTurn&&!crossesMedian)||
    replaced.some(i=>/^DEPART|^ARRIVE|ROUNDABOUT|MOTORWAY|FREEWAY/.test(i.maneuver)))return route;
 const sections=route.sections||[];
 if(sections.some(s=>s.endPointIndex>=first&&s.startPointIndex<last&&
    (s.sectionType==='TOLL'||s.simpleCategory==='ROAD_CLOSURE')))return route;

 // Interpolate TomTom's route distance and time at the two cut points.
 const along=[0];
 for(let i=1;i<points.length;i++)along.push(along[i-1]+bayuMetres(points[i-1],points[i]));
 const measure=({index,fraction})=>{
  const next=instructions.findIndex(i=>i.pointIndex>=index);
  if(next<=0)return null;
  const a=instructions[next-1],b=instructions[next];
  const position=along[index-1]+(along[index]-along[index-1])*fraction;
  const span=along[b.pointIndex]-along[a.pointIndex];
  if(!(span>0))return null;
  const f=(position-along[a.pointIndex])/span;
  return [a.routeOffsetInMeters+f*(b.routeOffsetInMeters-a.routeOffsetInMeters),
          a.travelTimeInSeconds+f*(b.travelTimeInSeconds-a.travelTimeInSeconds)];
 };
 const before=measure(entry),after=measure(exit);
 if(!before||!after||![...before,...after].every(Number.isFinite))return route;
 const distanceRemoved=after[0]-before[0],secondsRemoved=after[1]-before[1];
 if(distanceRemoved<100||distanceRemoved>500||secondsRemoved<0)return route;

 const point=([longitude,latitude])=>({longitude,latitude});
 const approachDistance=bayuMetres(entry.crossing,bayuWest);
 const crossingDistance=approachDistance+bayuMetres(bayuWest,bayuEast)+bayuMetres(bayuEast,exit.crossing);
 const distanceDelta=Math.round(crossingDistance-distanceRemoved);
 // Allow for slowing and crossing the median at the replacement turn.
 const timeDelta=8-Math.round(secondsRemoved);
 const indexDelta=first+2-last;
 const turn={pointIndex:first,point:point(bayuWest),maneuver:'MAKE_UTURN',
  routeOffsetInMeters:Math.round(before[0]+approachDistance),travelTimeInSeconds:Math.round(before[1])+1};
 const adjustedInstructions=[...instructions.filter(i=>i.pointIndex<first),turn,
  ...instructions.filter(i=>i.pointIndex>=last).map(i=>({...i,pointIndex:i.pointIndex+indexDelta,
   routeOffsetInMeters:i.routeOffsetInMeters+distanceDelta,travelTimeInSeconds:i.travelTimeInSeconds+timeDelta}))];
 const shiftedSections=sections.filter(s=>s.endPointIndex<first||s.startPointIndex>=last)
  .map(s=>s.startPointIndex<last?s:{...s,startPointIndex:s.startPointIndex+indexDelta,endPointIndex:s.endPointIndex+indexDelta});
 return {...route,bayuCrossover:true,legs:[{...leg,points:[...leg.points.slice(0,first),point(bayuWest),point(bayuEast),...leg.points.slice(last)]}],
  guidance:{...route.guidance,instructions:adjustedInstructions},sections:shiftedSections,
  summary:{...route.summary,lengthInMeters:route.summary.lengthInMeters+distanceDelta,
   travelTimeInSeconds:route.summary.travelTimeInSeconds+timeDelta,trafficDelayInSeconds:null}};
}
// Surveyed turn at Delima 3, followed by the OSM eastbound carriageway
// (603299749 / 1209930156) to its entry at the roundabout.
const delimaEastboundLane=[
 [101.45078,2.97473],[101.4507987,2.9747865],[101.4509055,2.974789],
 [101.4510691,2.974793],[101.4524716,2.9748081],[101.4552831,2.9747897],
 [101.455576,2.974786],[101.4571331,2.9747818]
];
function alignDelimaRightTurn(route){
 if(route.legs.length!==1)return route;
 const leg=route.legs[0],instructions=route.guidance.instructions;
 const coords=leg.points.map(p=>[p.longitude,p.latitude]);
 const turnIndex=instructions.findIndex(step=>step.maneuver==='TURN_RIGHT'&&
  bayuMetres(coords[step.pointIndex],[101.45079,2.97463])<12);
 const turn=instructions[turnIndex];
 if(!turn)return route;
 const roundaboutIndex=instructions.findIndex((step,i)=>i>turnIndex&&
  /ROUNDABOUT/.test(step.maneuver)&&bayuMetres(coords[step.pointIndex],[101.45713,2.97472])<9);
 if(roundaboutIndex<0)return route;
 const roundabout=instructions[roundaboutIndex];
 const first=turn.pointIndex,entry=roundabout.pointIndex;
 const between=instructions.slice(turnIndex+1,roundaboutIndex);
 if(between.some(step=>!/^(TURN_LEFT|BEAR_LEFT|KEEP_LEFT|STRAIGHT)$/.test(step.maneuver)||
  step.pointIndex>first+7||coords[step.pointIndex][0]>101.45110))return route;
 const corridor=coords.slice(first+1,entry);
 if(!corridor.some(([lon,lat])=>lon>=101.45109&&lat<2.97470)||
    !corridor.every(([lon,lat])=>lon>=101.45070&&lon<=101.45715&&lat>=2.97460&&lat<=2.97486))return route;
 const mappedEntry=delimaEastboundLane.at(-1);
 const join=coords.findIndex((point,index)=>index>entry&&index<=entry+8&&
  point[1]>=mappedEntry[1]&&bayuMetres(point,mappedEntry)<6);
 if(join<0||instructions.slice(roundaboutIndex+1).some(step=>step.pointIndex<join))return route;
 const sections=route.sections||[];
 if(sections.some(section=>section.endPointIndex>first&&section.startPointIndex<join&&
  (section.sectionType==='TOLL'||section.simpleCategory==='ROAD_CLOSURE')))return route;
 const asPoint=([longitude,latitude])=>({longitude,latitude});
 const head=[...leg.points.slice(0,first+1),...delimaEastboundLane.map(asPoint)];
 const indexDelta=head.length-join;
 return {...route,legs:[{...leg,points:[...head,...leg.points.slice(join)]}],
  guidance:{...route.guidance,instructions:[
   ...instructions.slice(0,turnIndex),{...turn,street:'Persiaran Delima'},
   {...roundabout,pointIndex:head.length-1,point:asPoint(mappedEntry)},
   ...instructions.slice(roundaboutIndex+1).map(step=>({...step,pointIndex:step.pointIndex+indexDelta}))
  ]},
  sections:sections.filter(section=>section.endPointIndex<=first||section.startPointIndex>=join)
   .map(section=>section.startPointIndex>=join?{...section,startPointIndex:section.startPointIndex+indexDelta,
    endPointIndex:section.endPointIndex+indexDelta}:section)
 };
}
// West approach (Jalan Johan Setia) to northbound Jalan Kebun: OSM
// ways 933154835 / 853994932 / 261399318. OSM way 853994932 is a
// connected one-way secondary_link, independently selected by Valhalla auto
// routing on 2026-12-14 (MYT). Keep this narrowly scoped to hybrid Car mode.
const kebunSlipPath=[
 [101.5056188,2.9794518],[101.5057057,2.9794510],[101.5063886,2.9795763],
 [101.5065002,2.9796508],[101.5065395,2.9797082],[101.5065553,2.9797901],
 [101.5065697,2.9798850],[101.5065281,2.9799586]
];
const kebunMainTurn=[101.5067929,2.9795020];
function kebunSlipCorrection(route){
 if(route.legs?.length!==1)return route;
 const leg=route.legs[0],instructions=route.guidance?.instructions,points=leg.points;
 if(!Array.isArray(instructions)||!Array.isArray(points)||points.length<5)return route;
 const coords=points.map(p=>[p.longitude,p.latitude]);
 const turnIndex=instructions.findIndex((step,i)=>i>0&&i<instructions.length-1&&step.maneuver==='TURN_LEFT'&&
  coords[step.pointIndex]&&bayuMetres(coords[step.pointIndex],kebunMainTurn)<=26&&
  (!step.street||/jalan\s+kebun/i.test(step.street)));
 if(turnIndex<0)return route;
 const turn=instructions[turnIndex],prev=instructions[turnIndex-1],next=instructions[turnIndex+1];
 const along=[0];for(let i=1;i<coords.length;i++)along.push(along[i-1]+bayuMetres(coords[i-1],coords[i]));
 // Find the two joins on the correct directed approach and departure.
 // The bearing check prevents matching the parallel opposite carriageway.
 function locate(target,first,last,heading){
  let best=null;
  for(let i=first;i<last;i++){
   const a=coords[i],b=coords[i+1],dx=(b[0]-a[0])*.99865,dy=b[1]-a[1],len=Math.hypot(dx,dy);
   if(!len||(dx*heading[0]+dy*heading[1])/len<.75)continue;
   const x=(target[0]-a[0])*.99865,y=target[1]-a[1],t=(x*dx+y*dy)/(len*len);
   if(t<-.001||t>1.001)continue;
   const fraction=Math.max(0,Math.min(1,t)),point=[a[0]+(b[0]-a[0])*fraction,a[1]+(b[1]-a[1])*fraction],distance=bayuMetres(point,target);
   if(distance<=10&&(!best||distance<best.distance))best={i,fraction,point,distance,metres:along[i]+fraction*(along[i+1]-along[i])};
  }
  return best;
 }
 const entry=locate(kebunSlipPath[0],prev.pointIndex,turn.pointIndex,[1,0]);
 const exit=locate(kebunSlipPath.at(-1),turn.pointIndex,next.pointIndex,[-.5,.866]);
 if(!entry||!exit||entry.metres<3||exit.metres<=entry.metres||entry.i>=turn.pointIndex||exit.i<turn.pointIndex)return route;
 // Do not turn back onto a missed slip road or alter another maneuver.
 const tailIndex=exit.i+1,headIndex=entry.i;
 if(prev.pointIndex>headIndex||next.pointIndex<tailIndex)return route;
 const corridor=coords.slice(headIndex+1,tailIndex);
 if(!corridor.length||!corridor.every(([lon,lat])=>lon>=101.50552&&lon<=101.50694&&lat>=2.97930&&lat<=2.98006))return route;
 if(!corridor.some(p=>bayuMetres(p,kebunMainTurn)<16))return route;
 const oldLength=exit.metres-entry.metres;
 const mappedLength=kebunSlipPath.reduce((sum,p,i)=>sum+(i?bayuMetres(kebunSlipPath[i-1],p):0),0);
 if(oldLength<150||oldLength>260||oldLength-mappedLength<15)return route;
 const sections=route.sections||[];
 // Do not override any closure or toll section overlapping the replacement.
 if(sections.some(s=>s.endPointIndex>headIndex&&s.startPointIndex<tailIndex&&(s.sectionType==='TOLL'||s.simpleCategory==='ROAD_CLOSURE')))return route;
 const inserted=kebunSlipPath.map(([longitude,latitude])=>({longitude,latitude}));
 const newPoints=[...points.slice(0,headIndex+1),...inserted,...points.slice(tailIndex)];
 const firstInserted=headIndex+1,shift=firstInserted+inserted.length-tailIndex;
 // The route is changed only inside the two anchors. Preserve the original
 // provider time as a conservative estimate, but put the instruction at the
 // actual slip-road diverge and adjust all following route distances.
 const geomLength=arr=>arr.reduce((sum,p,i)=>sum+(i?bayuMetres(arr[i-1],p):0),0);
 const oldGeom=along[tailIndex]-along[headIndex],newGeom=geomLength([coords[headIndex],...kebunSlipPath,coords[tailIndex]]);
 const delta=Math.round(newGeom-oldGeom);
 if(delta>=-10||delta<-100)return route;
 const fractionBefore=(entry.metres-along[prev.pointIndex])/(along[turn.pointIndex]-along[prev.pointIndex]);
 const fractionAfter=(exit.metres-along[turn.pointIndex])/(along[next.pointIndex]-along[turn.pointIndex]);
 if(![fractionBefore,fractionAfter].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return route;
 const entryOffset=prev.routeOffsetInMeters+fractionBefore*(turn.routeOffsetInMeters-prev.routeOffsetInMeters);
 const entryTime=prev.travelTimeInSeconds+fractionBefore*(turn.travelTimeInSeconds-prev.travelTimeInSeconds);
 const exitTime=turn.travelTimeInSeconds+fractionAfter*(next.travelTimeInSeconds-turn.travelTimeInSeconds);
 const toTurn=bayuMetres(entry.point,kebunSlipPath[0])+bayuMetres(kebunSlipPath[0],kebunSlipPath[1]);
 const replacementLength=bayuMetres(entry.point,kebunSlipPath[0])+mappedLength+bayuMetres(kebunSlipPath.at(-1),exit.point);
 const turnOffset=Math.round(entryOffset+toTurn),turnTime=Math.round(entryTime+(exitTime-entryTime)*Math.min(1,toTurn/replacementLength));
 if(turnOffset<prev.routeOffsetInMeters||turnOffset>next.routeOffsetInMeters+delta||turnTime<prev.travelTimeInSeconds||turnTime>next.travelTimeInSeconds)return route;
 const adjustedInstructions=[
  ...instructions.slice(0,turnIndex),
  {...turn,pointIndex:firstInserted+1,point:inserted[1],routeOffsetInMeters:turnOffset,travelTimeInSeconds:turnTime,street:'Jalan Kebun',message:'Turn left onto Jalan Kebun'},
  ...instructions.slice(turnIndex+1).map(step=>({...step,pointIndex:step.pointIndex+shift,routeOffsetInMeters:step.routeOffsetInMeters+delta}))];
 // TomTom congestion over the bypassed main junction cannot be assigned
 // to the slip lane. Keep the unaffected portions of traffic sections.
 const adjustedSections=sections.flatMap(section=>{
  const a=section.startPointIndex,b=section.endPointIndex;
  if(!Number.isInteger(a)||!Number.isInteger(b))return [];
  if(b<=headIndex)return [section];
  if(a>=tailIndex)return [{...section,startPointIndex:a+shift,endPointIndex:b+shift}];
  const result=[];
  if(a<headIndex)result.push({...section,endPointIndex:headIndex});
  if(b>tailIndex)result.push({...section,startPointIndex:tailIndex+shift,endPointIndex:b+shift});
  return result;
 });
 return {...route,kebunSlip:true,legs:[{...leg,points:newPoints}],
  guidance:{...route.guidance,instructions:adjustedInstructions},sections:adjustedSections,
  summary:{...route.summary,lengthInMeters:route.summary.lengthInMeters+delta}};
}
// TomTom marks the southbound Jalan Langat (FT5) through lane as Keep right
// before the first signal at Pandamaran Interchange. Verify both crossings
// on the same carriageway before omitting that cue.
function pandamaranThroughCue(step,next,points){
 if(step.maneuver!=='KEEP_RIGHT'||step.exitNumber||!Array.isArray(step.roadNumbers)||!step.roadNumbers.includes('5')||
    !/^Jalan Langat$/i.test(routeText(step.street))||!next)return false;
 const approach=points[step.pointIndex];
 const north=[101.45176,2.98450],south=[101.45247,2.98380];
 if(approach[1]<=north[1]||bayuMetres(approach,[101.45150,2.98481])>28)return false;
 for(let index=step.pointIndex+1;index<=next.pointIndex;index++){
  const [a,b]=[points[index-1],points[index]];
  if(a[0]===b[0]&&a[1]===b[1])continue;
  if(b[0]<=a[0]||b[1]>=a[1])return false;
  if(b[1]>north[1])continue;
  const from=Math.min(a[1],north[1]),to=Math.max(b[1],south[1]);
  // Test the clipped segment against the through-lane corridor.
  for(const lat of [from,to]){
   const lon=a[0]+(b[0]-a[0])*(lat-a[1])/(b[1]-a[1]);
   const expected=north[0]+(south[0]-north[0])*(lat-north[1])/(south[1]-north[1]);
   if(Math.abs(lon-expected)>.00010)return false;
  }
  if(to===south[1])return true;
 }
 return false;
}
// A generic TAKE_EXIT instruction does not mean straight ahead. Use the
// provider's explicit side or signed angle, then (only if necessary) infer
// the branch from nearby route coordinates. Never invent an exit side from
// driving-side convention, a destination name, or a later maneuver.
function rampMessageSide(message){
 const action=message.split(/\b(?:then|onto|towards?|for)\b|;/i)[0];
 const patterns=[
  /\b(?:take|use|follow)\s+(?:the\s+)?(left|right)(?:[- ]hand)?\s+(?:exit|ramp)\b/i,
  /\b(?:exit|ramp)(?:\s+\d{1,5}[A-Z]?)?\s+(?:(?:on|to)\s+(?:the\s+)?)?(left|right)\b/i,
  /^(?:keep|bear|turn)\s+(?:slightly\s+)?(left|right)\b/i
 ];
 for(const pattern of patterns){const side=action.match(pattern)?.[1];if(side)return side.toLowerCase();}
 return null;
}
function rampGeometrySide(points,previous,step,next){
 if(!previous||!next||previous.pointIndex>=step.pointIndex||next.pointIndex<=step.pointIndex)return null;
 const origin=[step.point.longitude,step.point.latitude],cos=Math.cos(origin[1]*Math.PI/180);
 const xy=p=>[(p[0]-origin[0])*111320*cos,(p[1]-origin[1])*111320];
 // Walk at most 80 m either side of the exact maneuver, without crossing
 // adjacent instructions. Interpolate along even sparse polyline segments.
 function samples(direction,boundary,targets){
  let last=[0,0],travelled=0;const out=[];
  const end=direction<0?boundary.pointIndex:boundary.pointIndex+1;
  for(let j=step.pointIndex+(direction>0?1:0);direction*j<=direction*end&&out.length<targets.length;j+=direction){
   const p=j===end?[boundary.point.longitude,boundary.point.latitude]:points[j];
   if(!p)break;
   const b=xy(p),dx=b[0]-last[0],dy=b[1]-last[1],length=Math.hypot(dx,dy);
   if(length>0){
    while(out.length<targets.length&&targets[out.length]<=travelled+length){
     const t=(targets[out.length]-travelled)/length;
     out.push([last[0]+dx*t,last[1]+dy*t]);
    }
    travelled+=length;
   }
   last=b;
  }
  return out;
 }
 const before=samples(-1,previous,[20,45]),after=samples(1,next,[20,45,80]);
 if(before.length<2||after.length<2)return null;
 const bearing=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI;
 const delta=(a,b)=>(b-a+540)%360-180;
 const heading=bearing(before[0],[0,0]);
 // A substantially curved approach is ambiguous: no guessed side.
 if(Math.abs(delta(heading,bearing(before[1],before[0])))>12)return null;
 const turns=after.map(p=>delta(heading,bearing([0,0],p)));
 const sign=Math.sign(turns[1]);
 if(!sign||Math.abs(turns[1])<10||Math.abs(turns[1])>115)return null;
 // Require consistent close-to-junction evidence, or a nearly tangent
 // start followed by a sustained, same-side departure within 80 metres.
 const near=turns[0]*sign,far=turns[2]*sign;
 if(near< -2||Math.abs(turns[0])>115)return null;
 if(near<4&&!(Number.isFinite(far)&&far>=14&&far<=115))return null;
 if(Number.isFinite(far)&&(far<4||far>115))return null;
 return sign<0?'left':'right';
}
function rampModifier(code,message,step,points,previous,next,type){
 const explicit=/(?:^|_)LEFT$/.test(code)?'left':/(?:^|_)RIGHT$/.test(code)?'right':null;
 if(explicit)return explicit;
 const textSide=rampMessageSide(message);
 const angle=step.turnAngleInDecimalDegrees;
 // TomTom REST guidance: negative is left, positive is right. A generic
 // exit can report zero for a nearly tangent branch; inspect local geometry.
 const angleSide=Number.isFinite(angle)&&angle!==0&&Math.abs(angle)<180?(angle<0?'left':'right'):null;
 if(textSide&&angleSide&&textSide!==angleSide)return type==='off ramp'?'unknown':'straight';
 if(textSide||angleSide)return textSide||angleSide;
 // Entrance ramps can legitimately be straight; geometry inference is
 // only for an explicitly identified exit. No additional provider call.
 return type==='off ramp'?rampGeometrySide(points,previous,step,next)||'unknown':'straight';
}
// Lane sections must identify the immediate approach to this exact maneuver.
 // Do not carry the provider's lanes/signs onto a locally corrected geometry.
const tomTomLaneDirections=new Set(['STRAIGHT','SLIGHT_LEFT','LEFT','SHARP_LEFT','SLIGHT_RIGHT','RIGHT','SHARP_RIGHT','LEFT_U_TURN','RIGHT_U_TURN']);
function tomTomLaneSections(route,i,previous,points){
 return (Array.isArray(route.sections)?route.sections:[]).filter(sec=>sec?.sectionType==='LANES'&&
  Number.isInteger(sec.startPointIndex)&&sec.startPointIndex>=0&&sec.startPointIndex>=previous?.pointIndex&&
  sec.startPointIndex<i.pointIndex&&sec.endPointIndex===i.pointIndex&&sec.endPointIndex<points.length);
}
function tomTomJunction(route,i,previous,points){
 const sign=routeText(i.signpostText).slice(0,160);
 const candidates=tomTomLaneSections(route,i,previous,points);
 let lanes=[];
 if(candidates.length===1&&Array.isArray(candidates[0].lanes)&&candidates[0].lanes.length>0&&candidates[0].lanes.length<=8){
  const raw=candidates[0].lanes;
  if(raw.every(l=>Array.isArray(l?.directions)&&l.directions.length>0&&l.directions.length<=4&&l.directions.every(d=>tomTomLaneDirections.has(d))&&(l.follow===undefined||l.directions.includes(l.follow)))){
   lanes=raw.map(l=>({directions:[...new Set(l.directions)],recommended:l.follow?[l.follow]:[]}));
   if(!lanes.some(l=>l.recommended.length))lanes=[];
  }
 }
 const motorway=(Array.isArray(route.sections)?route.sections:[]).filter(sec=>sec?.sectionType==='MOTORWAY'&&Number.isInteger(sec.startPointIndex)&&Number.isInteger(sec.endPointIndex)&&sec.startPointIndex>=0&&sec.endPointIndex<points.length&&sec.startPointIndex<sec.endPointIndex);
 const motorwayBefore=motorway.some(sec=>sec.startPointIndex<i.pointIndex&&sec.endPointIndex>=i.pointIndex);
 const motorwayAfter=motorway.some(sec=>sec.startPointIndex<=i.pointIndex&&sec.endPointIndex>i.pointIndex);
 return {sign,lanes,...(motorwayBefore?{motorwayBefore:true}:{}),...(motorwayAfter?{motorwayAfter:true}:{})};
}
// A localized correction must not suppress genuine motorway junctions far
// away. Retrieve the ORIGINAL provider metadata, never the adjusted section
// indices. Require identical maneuver and original point objects across the
// immediate approach/departure, including the entire lane section if shown.
function untouchedTomTomJunctions(original,corrected){
 if(original?.legs?.length!==1||corrected?.legs?.length!==1)return ()=>null;
 const before=original.legs[0].points,after=corrected.legs[0].points;
 if(!Array.isArray(before)||!Array.isArray(after)||!Array.isArray(original.guidance?.instructions))return ()=>null;
 const originalCoords=before.map(p=>[p.longitude,p.latitude]);
 const correctedCoords=after.map(p=>[p.longitude,p.latitude]);
 const originIndex=new Map();
 for(let n=0;n<before.length;n++)originIndex.set(before[n],originIndex.has(before[n])?-1:n);
 const oldGuidance=original.guidance.instructions.filter((step,index,all)=>!pandamaranThroughCue(step,all[index+1],originalCoords));
 const oldSteps=new Map();
 for(let n=0;n<oldGuidance.length;n++){
  const step=oldGuidance[n],idx=step.pointIndex;
  oldSteps.set(idx,oldSteps.has(idx)?null:{step,previous:oldGuidance[n-1]});
 }
 // Reused point objects are preserved by the correction functions. Inserted,
 // replaced, reordered or unrecognized points fail closed. No guessed match.
 function sameSpan(first,last,shift){
  if(first<0||last>=after.length||first>last||first+shift<0||last+shift>=before.length)return false;
  for(let n=first;n<=last;n++)if(after[n]!==before[n+shift])return false;
  return true;
 }
 function sameManeuver(a,b){
  if(!a||!b||a.maneuver!==b.maneuver||a.point?.longitude!==b.point?.longitude||a.point?.latitude!==b.point?.latitude)return false;
  for(const field of ['street','message','signpostText','exitNumber','roundaboutExitNumber','roadNumbers'])if(JSON.stringify(a[field])!==JSON.stringify(b[field]))return false;
  return true;
 }
 return (step,previous)=>{
  const ci=step.pointIndex,oi=originIndex.get(after[ci]);
  if(!Number.isInteger(oi)||oi<0)return null;
  const originalStep=oldSteps.get(oi);
  if(!originalStep||!sameManeuver(step,originalStep.step))return null;
  // Keep at least 60 m of unchanged geometry on both sides. The renderer
  // derives the junction arms from the nearby route, not the display trace.
  let first=ci,last=ci,metres=0;
  while(first>0&&metres<60){metres+=bayuMetres(correctedCoords[first],correctedCoords[first-1]);first--}
  metres=0;
  while(last<after.length-1&&metres<60){metres+=bayuMetres(correctedCoords[last],correctedCoords[last+1]);last++}
  const shift=oi-ci;
  if(!sameSpan(first,last,shift))return null;
  if(first===0&&first+shift!==0||last===after.length-1&&last+shift!==before.length-1)return null;
  // On an exit to an unnumbered road, the preceding E-reference must still
  // agree with the provider approach. Otherwise suppress rather than guess.
  if(JSON.stringify(previous?.roadNumbers)!==JSON.stringify(originalStep.previous?.roadNumbers))return null;
  const data=tomTomJunction(original,originalStep.step,originalStep.previous,originalCoords);
  if(data.lanes.length){
   const lane=tomTomLaneSections(original,originalStep.step,originalStep.previous,originalCoords)[0];
   if(!lane||!sameSpan(lane.startPointIndex-shift,lane.endPointIndex-shift,shift))data.lanes=[];
  }
  return data;
 };
}
function normalizeLiveRoute(route,checkedAt,junction=false,corrected=false){const summary=route.summary,points=(route.legs||[]).flatMap(l=>(l.points||[]).map(p=>[p.longitude,p.latitude])),instructions=route.guidance?.instructions;if(!summary||!Number.isFinite(summary.travelTimeInSeconds)||summary.travelTimeInSeconds<=0||!Number.isFinite(summary.lengthInMeters)||summary.lengthInMeters<=0||points.length<2||points.length>100000||!points.every(routePoint)||!Array.isArray(instructions)||instructions.length<2)throw Error('Incomplete route');if((route.sections||[]).some(s=>s.simpleCategory==='ROAD_CLOSURE'))throw Error('Closed route');if(globalThis.LapanRoadRestrictions.blockedDelimaThrough?.(points))throw Error('Delima northbound through restriction');if(globalThis.LapanRoadRestrictions.blockedDelimaSouthbound?.(points))throw Error('Delima southbound left only restriction');if(globalThis.LapanRoadRestrictions.blocked(points))throw Error('Reported restricted junction');
const duration=summary.travelTimeInSeconds,distance=summary.lengthInMeters;let lastIndex=-1,lastOffset=-1,lastTime=-1;const records=instructions.map(i=>{if(!Number.isInteger(i.pointIndex)||i.pointIndex<0||i.pointIndex>=points.length||i.pointIndex<lastIndex||!Number.isFinite(i.routeOffsetInMeters)||i.routeOffsetInMeters<lastOffset||i.routeOffsetInMeters>distance+10||!Number.isFinite(i.travelTimeInSeconds)||i.travelTimeInSeconds<lastTime||i.travelTimeInSeconds>duration+10||!routePoint([i.point?.longitude,i.point?.latitude]))throw Error('Invalid guidance');lastIndex=i.pointIndex;lastOffset=i.routeOffsetInMeters;lastTime=i.travelTimeInSeconds;return i});if(records[0].maneuver!=='DEPART'||!/^ARRIVE/.test(records.at(-1).maneuver)||records[0].routeOffsetInMeters>10||Math.abs(records.at(-1).routeOffsetInMeters-distance)>30)throw Error('Missing endpoints');
const guidance=records.filter((step,index)=>!pandamaranThroughCue(step,records[index+1],points));
const junctionFor=!junction?()=>null:!corrected?(step,previous)=>tomTomJunction(route,step,previous,points):untouchedTomTomJunctions(corrected,route);
const steps=guidance.map((i,n)=>{const next=guidance[n+1],point=[i.point.longitude,i.point.latitude],code=i.maneuver||'';
 const type=code==='DEPART'?'depart':/^ARRIVE/.test(code)?'arrive':/ROUNDABOUT/.test(code)?(/^EXIT_ROUNDABOUT/.test(code)?'exit roundabout':'roundabout'):/^(ENTRANCE_RAMP|ENTER_(MOTORWAY|FREEWAY|HIGHWAY))/.test(code)?'on ramp':/EXIT/.test(code)?'off ramp':/KEEP|BEAR/.test(code)?'fork':code==='STRAIGHT'?'continue':'turn';
 const message=routeText(i.message),modifier=/ramp$/.test(type)?rampModifier(code,message,i,points,guidance[n-1],next,type):/LEFT/.test(code)?'left':/RIGHT/.test(code)?'right':code==='MAKE_UTURN'?'uturn':'straight';
 const verifiedJunction=junctionFor(i,guidance[n-1]);
 let coordinates=next?[point,...points.slice(i.pointIndex+1,next.pointIndex+1),[next.point.longitude,next.point.latitude]]:[point];coordinates=coordinates.filter((p,j,a)=>!j||p[0]!==a[j-1][0]||p[1]!==a[j-1][1]);return {name:routeText(i.street),ref:Array.isArray(i.roadNumbers)?i.roadNumbers.map(routeText).filter(Boolean).join(';'):'',exits:Number.isInteger(i.exitNumber)&&i.exitNumber>0?String(i.exitNumber):routeText(i.exitNumber),destinations:routeText(i.signpostText),instruction:message,...(junction?(verifiedJunction?{junction:verifiedJunction}:{junctionSuppressed:true}):{}),distance:next?Math.max(0,next.routeOffsetInMeters-i.routeOffsetInMeters):0,duration:next?Math.max(0,next.travelTimeInSeconds-i.travelTimeInSeconds):0,geometry:{type:'LineString',coordinates},maneuver:{location:point,type,modifier,...(Number.isInteger(i.roundaboutExitNumber)?{exit:i.roundaboutExitNumber}:{})}}});
const tollSections=(route.sections||[]).filter(s=>s.sectionType==='TOLL'&&Number.isInteger(s.startPointIndex)&&Number.isInteger(s.endPointIndex)&&s.startPointIndex>=0&&s.endPointIndex<points.length&&s.startPointIndex<s.endPointIndex).map(s=>({startPointIndex:s.startPointIndex,endPointIndex:s.endPointIndex}));
return {duration,distance,tollSections,trafficSections:routeTrafficSections(route,points),geometry:{type:'LineString',coordinates:points},legs:[{steps}],provider:'TomTom',closureCheckedAt:checkedAt,trafficCheckedAt:checkedAt,trafficDelay:route.bayuCrossover?null:Number(summary.trafficDelayInSeconds)||0};}
// Correction functions retain original point objects for unchanged road
// segments and insert new points only inside their manually corrected spans.
// Protect every inserted or changed edge, with its two original join anchors.
function protectedCorrectionRanges(original,corrected){
 if(original===corrected)return [];
 if(original.legs?.length!==1||corrected.legs?.length!==1)return null;
 const before=original.legs[0].points,after=corrected.legs[0].points;
 if(!Array.isArray(before)||!Array.isArray(after)||after.length<2)return null;
 const indices=new Map(before.map((point,index)=>[point,index])),ranges=[];
 for(let i=1;i<after.length;i++){
  const prev=indices.get(after[i-1]),next=indices.get(after[i]);
  if(prev!==undefined&&next===prev+1)continue;
  const last=ranges.at(-1);
  if(last&&last.end===i-1)last.end=i;
  else ranges.push({start:i-1,end:i});
 }
 return ranges;
}
export async function planLiveRoute(request,env={},estimateTolls=async()=>null){const json=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'private, no-store'}}),u=new URL(request.url);if(request.method!=='POST')return json({error:'POST required'},405);if(request.headers.get('origin')&&request.headers.get('origin')!==u.origin)return json({error:'Origin not allowed'},403);let body;try{const raw=await request.text();if(raw.length>1024)throw Error();body=JSON.parse(raw);if(!body||Object.keys(body).some(k=>!['from','to','alternatives','purpose','refresh','vehicle','avoidTolls'].includes(k))||(body.avoidTolls!==undefined&&typeof body.avoidTolls!=='boolean')||(body.vehicle!==undefined&&!['car','motorcycle'].includes(body.vehicle))||!routePoint(body.from)||!routePoint(body.to)||typeof body.alternatives!=='boolean'||(body.refresh!==undefined&&typeof body.refresh!=='boolean')||(body.purpose!==undefined&&!['planning','rerouting'].includes(body.purpose)))throw Error()}catch{return json({error:'Choose valid Malaysian starting and destination points.'},400)}if(env.TOMTOM_ROUTING_DISABLED==='true')return json({error:'TomTom routing is disabled for OSRM staging tests.',allowBasic:true},503);if(!env.TOMTOM_API_KEY)return json({error:'Live routing is unavailable. Closures have not been checked.',allowBasic:true},503);
if(Date.now()<routeProviderPauseUntil)return json({error:'Live routing is temporarily limited. Please wait before retrying.',allowBasic:true,retryAfterSeconds:Math.ceil((routeProviderPauseUntil-Date.now())/1000)},429);
const junction=request.headers.get('x-lapan-junction-preview')==='1';
const precision=env.TOMTOM_GEOMETRY_MODE==='original'?'default':'full';
const hybrid=['production','staging'].includes(env.LAPAN_ENVIRONMENT)&&env.TOMTOM_GEOMETRY_MODE==='hybrid';
const key=JSON.stringify({precision,hybrid,junction,from:body.from,to:body.to,alternatives:body.alternatives,vehicle:body.vehicle||'car',avoidTolls:body.avoidTolls===true}),now=Date.now(),cached=liveRouteCache.get(key);if(body.refresh)liveRouteCache.delete(key);if(!body.refresh&&cached&&now-cached.at<((body.purpose||'planning')==='planning'?120000:30000))return json(cached.data);if(liveRoutePending.has(key))return (await liveRoutePending.get(key)).clone();const ip=request.headers.get('cf-connecting-ip')||'anonymous',client=liveRouteClients.get(ip);if(client&&now-client.at<60000&&client.n>=15||liveRouteInFlight>=4)return json({error:'Live routing is busy. Please retry shortly.',allowBasic:true},429);liveRouteClients.set(ip,client&&now-client.at<60000?{at:client.at,n:client.n+1}:{at:now,n:1});if(liveRouteClients.size>1000)liveRouteClients.delete(liveRouteClients.keys().next().value);liveRouteInFlight++;
const work=(async()=>{
 try{
  const a=body.from,b=body.to,url=new URL(`https://api.tomtom.com/routing/1/calculateRoute/${a[1]},${a[0]}:${b[1]},${b[0]}/json`);
  for(const [k,v]of Object.entries({key:env.TOMTOM_API_KEY,traffic:'true',departAt:'now',routeType:'fastest',travelMode:body.vehicle||'car',routeRepresentation:'polyline',coordinatePrecision:precision,instructionsType:'text',language:'en-GB',maxAlternatives:body.alternatives?'2':'0',sectionType:'traffic'}))url.searchParams.set(k,v);
  url.searchParams.append('sectionType','toll');
  if(junction){url.searchParams.append('sectionType','lanes');url.searchParams.append('sectionType','motorway')}
  if(body.avoidTolls)url.searchParams.append('avoid','tollRoads');
  const avoidAreas=globalThis.LapanRoadRestrictions.avoidAreas(),hasAreas=avoidAreas.rectangles.length>0;
  const signal=AbortSignal.timeout(body.avoidTolls?12000:18000);
  async function fetchRoutes(withAreas,routeURL=url,requestSignal=signal,areas=avoidAreas){
   const options=withAreas?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({avoidAreas:areas})}:{method:'GET'};
   await globalThis.LapanTomTomUsage?.record(env,body.purpose||'planning');
   return fetch(routeURL.toString(),{...options,signal:requestSignal});
  }
  const noRoute=(restricted=false)=>json({error:body.avoidTolls?'No route avoiding tolls was found. Try Faster or change your starting point or destination.':'No usable route avoiding reported restrictions was returned. Try a nearby accessible starting point or destination.',allowBasic:false,...(restricted?{code:'restricted-route'}:{})},422);
  function upstreamError(response){
   if(response.status===429){
    const retry=tomTomRetrySeconds(response);
    routeProviderPauseUntil=Date.now()+retry*1000;
    return json({error:'Live routing allowance or request limit reached. Please wait before retrying.',allowBasic:true,retryAfterSeconds:retry},429);
   }
   if([400,404,422].includes(response.status))return body.avoidTolls?noRoute():json({error:'No live route could be calculated. Try a nearby accessible starting point or destination.',allowBasic:false},422);
   console.warn('TomTom routing upstream failure',{status:response.status});
   return json({error:'Live routing is unavailable. Please retry; closures have not been checked.',allowBasic:true},502);
  }
  async function routeCandidates(response){
   const raw=await response.json(),checkedAt=new Date().toISOString(),routes=[];
   let blocked=false,blockedDelima=false,blockedSouth=false;
   for(const route of (raw.routes||[]).slice(0,6)){
    if(body.avoidTolls&&route.sections?.some(s=>s.sectionType==='TOLL'))continue;
    try{
     let normalized=normalizeLiveRoute(route,checkedAt,junction);
     const crossover=body.vehicle==='motorcycle'?route:applyBayuCrossover(route);
     const local=useBayuDamaiRoundabout(alignDelimaRightTurn(crossover),b);
     const corrected=hybrid&&body.vehicle!=='motorcycle'?kebunSlipCorrection(local):local;
     let selectedRoute=route;
     if(corrected!==route){
      try{
       normalized=normalizeLiveRoute(corrected,checkedAt,junction,route);
       if(crossover!==route)normalized.bayuCrossover=true;
       if(corrected.bayuRoundabout){normalized.bayuRoundabout=true;normalized.trafficDelay=null;}
       if(corrected.kebunSlip){normalized.kebunSlip=true;normalized.trafficDelay=null;}
       selectedRoute=corrected;
      }catch{/* Keep the validated original if the adjustment cannot be normalized. */}
     }
     normalized.vehicle=body.vehicle||'car';
     routes.push({normalized,route:selectedRoute,originalRoute:hybrid?route:null,protectedRanges:hybrid?protectedCorrectionRanges(route,selectedRoute):[]});
    }catch(error){
     if(error.message==='Reported restricted junction')blocked=true;
     if(error.message==='Delima northbound through restriction')blockedDelima=true;
     if(error.message==='Delima southbound left only restriction')blockedSouth=true;
    }
   }
   return {routes,checkedAt,blocked,blockedDelima,blockedSouth};
  }
  // Check every candidate against Lapan's restrictions. Send avoidance areas only
  // when the standard toll-avoidance request cannot produce a legal candidate.
  const nearDivider=[a,b].some(([lon,lat])=>avoidAreas.rectangles.some(({southWestCorner:corner})=>
   Math.abs(lon-corner.longitude)<0.02&&Math.abs(lat-corner.latitude)<0.02));
  const canRetryDividerSearch=body.alternatives&&body.purpose!=='rerouting'&&!body.avoidTolls&&nearDivider;
  let response=await fetchRoutes(hasAreas&&!body.avoidTolls);
  if(!response.ok&&!(canRetryDividerSearch&&[400,404,422].includes(response.status)))return upstreamError(response);
  let candidates=response.ok?await routeCandidates(response):{routes:[],blocked:false};
  if(body.avoidTolls&&hasAreas&&candidates.blocked&&!candidates.routes.length){
   response=await fetchRoutes(true);
   if(!response.ok)return upstreamError(response);
   candidates=await routeCandidates(response);
  }
  // The provider's avoidance area can suppress legal approaches near a divider.
  // Look for extra options without the provider polygons and validate every
  // returned shape against the original, precise restrictions before showing it.
  if(canRetryDividerSearch&&candidates.routes.length<2&&(!candidates.routes.length||Date.now()>=alternateRoutePauseUntil)){
   const alternateURL=new URL(url);
   alternateURL.searchParams.set('maxAlternatives','5');
   try{
    const extra=await fetchRoutes(false,alternateURL,AbortSignal.timeout(4000));
    if(extra.ok){
     const additional=await routeCandidates(extra);
     candidates.checkedAt??=additional.checkedAt;
     candidates.blocked||=additional.blocked;
     candidates.blockedDelima||=additional.blockedDelima;
     candidates.blockedSouth||=additional.blockedSouth;
     for(const candidate of additional.routes){
      const coordinates=JSON.stringify(candidate.normalized.geometry.coordinates);
      if(candidates.routes.some(({normalized})=>JSON.stringify(normalized.geometry.coordinates)===coordinates))continue;
      candidates.routes.push(candidate);
      if(candidates.routes.length===3)break;
     }
    }else if(extra.status===429){
     alternateRoutePauseUntil=Date.now()+tomTomRetrySeconds(extra)*1000;
    }
   }catch{/* An extra search failure leaves the checked primary route available. */}
  }
  if(!candidates.routes.length&&(candidates.blockedDelima||candidates.blockedSouth)){
   try{
    const retry=await fetchRoutes(true,url,AbortSignal.timeout(5000),globalThis.LapanRoadRestrictions.avoidAreas(candidates.blockedDelima,candidates.blockedSouth));
    if(retry.ok){
     const legal=await routeCandidates(retry);
     if(legal.routes.length)candidates=legal;
    }else if(retry.status===429)upstreamError(retry);
   }catch{/* Keep the restriction in effect if the provider retry fails. */}
  }
  if(!candidates.routes.length){
   if(!response.ok&&!candidates.blocked)return upstreamError(response);
   return noRoute(candidates.blocked||candidates.blockedDelima||candidates.blockedSouth);
  }
  if(candidates.routes.some(({normalized})=>normalized.bayuRoundabout)){
   candidates.routes.sort((a,b)=>Number(!!b.normalized.bayuRoundabout)-Number(!!a.normalized.bayuRoundabout));
  }
  // General near-side turn verification precedes display matching, for one
  // primary Car route only. Share a fixed latency budget with alignment.
  let junctionCheck=null,junctionDeadline=null;
  if(hybrid&&body.vehicle!=='motorcycle'&&typeof enhanceGeneralJunction==='function'){
   const primary=candidates.routes[0];junctionDeadline=Date.now()+5500;
   try{
    junctionCheck=await enhanceGeneralJunction(env,primary.route,body,primary.protectedRanges,junctionDeadline-1000);
    if(junctionCheck.route!==primary.route){
     const normalized=normalizeLiveRoute(junctionCheck.route,candidates.checkedAt,junction,primary.originalRoute||true);
     for(const flag of ['vehicle','bayuCrossover','bayuRoundabout','kebunSlip'])if(primary.normalized[flag]!==undefined)normalized[flag]=primary.normalized[flag];
     normalized.generalJunction=junctionCheck.route.generalJunction;normalized.trafficDelay=null;
     primary.route=junctionCheck.route;primary.normalized=normalized;
     primary.protectedRanges=protectedCorrectionRanges(primary.originalRoute,primary.route);
    }
   }catch{junctionCheck={attempted:true,status:'unverified'}}
  }
  const routes=await Promise.all(candidates.routes.slice(0,3).map(async({normalized,route})=>{
   try{normalized.tollEstimate=body.vehicle==='motorcycle'?null:await estimateTolls(route)}
   catch{normalized.tollEstimate=null}
   return normalized;
  }));
  if(hybrid){
   // Never replace the authoritative routing geometry. Protect local fixes by span.
   routes.forEach(route=>{route.geometryAlignment='fallback';route.alignmentReason='alternative'});
   try{
    const primary=routes[0];
    const ranges=candidates.routes[0].protectedRanges;
    if(junctionCheck?.attempted)primary.junctionCheck=primary.generalJunction?'applied':junctionCheck.status==='applied'?'unverified':junctionCheck.status;
    if(ranges===null)primary.alignmentReason='local-correction';
    else Object.assign(primary,await alignTomTomGeometry(env,primary,body,ranges,junctionCheck?.attempted?{deadline:junctionDeadline,maxSections:1}:{}));
   }catch{routes[0].alignmentReason='unavailable'}
  }
  const data={code:'Ok',routes,source:'TomTom',checkedAt:candidates.checkedAt};
  liveRouteCache.set(key,{at:Date.now(),data});
  if(liveRouteCache.size>60)liveRouteCache.delete(liveRouteCache.keys().next().value);
  return json(data);
 }catch{
  return json({error:'Live routing timed out or is unavailable. Closures have not been checked.',allowBasic:true},502);
 }finally{liveRouteInFlight--}
})();
liveRoutePending.set(key,work);try{return (await work).clone()}finally{liveRoutePending.delete(key)}}
