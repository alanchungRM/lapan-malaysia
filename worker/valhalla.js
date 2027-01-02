// Staging uses the FOSSGIS demo for limited evaluation. A dedicated HTTPS
// service can be configured without changing the routing adapter.
const valhallaDemo = 'https://valhalla1.openstreetmap.de';
const valhallaCache = new Map();
const valhallaPending = new Map();
let valhallaPauseUntil = 0;

function valhallaEndpoint(env) {
  try {
    const url = new URL(env.VALHALLA_URL || valhallaDemo);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    url.pathname = url.pathname.replace(/\/$/, '') + '/route';
    return url;
  } catch {
    return null;
  }
}

function decodeValhallaShape(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 1000000) throw Error('Invalid route shape');
  let index = 0, lat = 0, lon = 0;
  const points = [];
  function delta() {
    let result = 0;
    for (let shift = 0; shift <= 25; shift += 5) {
      const value = encoded.charCodeAt(index++) - 63;
      if (!Number.isInteger(value) || value < 0 || value > 63) break;
      result += (value & 31) * 2 ** shift;
      if (value < 32) return result % 2 ? -(result + 1) / 2 : result / 2;
    }
    throw Error('Invalid route coordinate');
  }
  while (index < encoded.length) {
    lat += delta();
    lon += delta();
    const point = [lon / 1e6, lat / 1e6];
    if (!routePoint(point) || points.length >= 100000) throw Error('Unsupported route coordinate');
    points.push(point);
  }
  if (points.length < 2) throw Error('Incomplete route shape');
  return points;
}

const valhallaManeuvers = {
  1:['depart','straight'], 2:['depart','right'], 3:['depart','left'],
  4:['arrive','straight'], 5:['arrive','right'], 6:['arrive','left'],
  7:['continue','straight'], 8:['continue','straight'],
  9:['turn','slight right'], 10:['turn','right'], 11:['turn','sharp right'],
  12:['turn','uturn'], 13:['turn','uturn'],
  14:['turn','sharp left'], 15:['turn','left'], 16:['turn','slight left'],
  17:['on ramp','straight'], 18:['on ramp','right'], 19:['on ramp','left'],
  20:['off ramp','right'], 21:['off ramp','left'],
  22:['fork','straight'], 23:['fork','right'], 24:['fork','left'],
  25:['merge','straight'], 26:['roundabout','straight'], 27:['exit roundabout','straight'],
  37:['merge','right'], 38:['merge','left'],
};
const valhallaText = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300) : '';
const valhallaMetric = value => Number.isFinite(value) && value >= 0;
const valhallaSign = entries => Array.isArray(entries) ? entries.map(entry => valhallaText(entry?.text)).filter(Boolean).slice(0, 4).join(';') : '';

const valhallaLaneBits=[[2,'STRAIGHT'],[4,'SHARP_LEFT'],[8,'LEFT'],[16,'SLIGHT_LEFT'],[32,'SLIGHT_RIGHT'],[64,'RIGHT'],[128,'SHARP_RIGHT'],[256,'U_TURN'],[512,'SLIGHT_LEFT'],[1024,'SLIGHT_RIGHT']];
function valhallaJunction(entry){
 const sign=valhallaSign(entry.sign?.exit_toward_elements)||valhallaSign(entry.sign?.exit_branch_elements)||valhallaSign(entry.sign?.exit_name_elements);
 const raw=entry.lanes;let lanes=[];
 const mask=2046,valid=n=>Number.isInteger(n)&&n>=0&&n<=mask&&(n&~mask)===0;
 const decode=n=>[...new Set(valhallaLaneBits.filter(([b])=>n&b).map(([,name])=>name))];
 // Reject unknown/undefined lane indications and inconsistent recommendation bits as a group.
 if(Array.isArray(raw)&&raw.length>0&&raw.length<=8&&raw.every(l=>valid(l?.directions)&&l.directions>0&&
   (l.active===undefined||(valid(l.active)&&(l.active&~l.directions)===0)))){
  lanes=raw.map(l=>({directions:decode(l.directions),recommended:decode(l.active||0)}));
  if(!lanes.some(l=>l.recommended.length)||lanes.some(l=>!l.directions.length||l.directions.length>4))lanes=[];
 }
 return {sign:sign.slice(0,160),lanes,...(entry.highway===true?{motorwayAfter:true}:{})};
}

function normalizeValhallaTrip(trip, vehicle, junction=false) {
  const summary = trip?.summary;
  const leg = trip?.legs?.[0];
  if (trip?.status !== 0 || trip.units !== 'kilometers' || trip.legs?.length !== 1 ||
      !valhallaMetric(summary?.time) || summary.time <= 0 ||
      !valhallaMetric(summary?.length) || summary.length <= 0) throw Error('Invalid route summary');

  const coordinates = decodeValhallaShape(leg.shape);
  const maneuvers = leg.maneuvers;
  if (!Array.isArray(maneuvers) || maneuvers.length < 2 || maneuvers.length > 10000 ||
      maneuvers[0].begin_shape_index !== 0 || maneuvers.at(-1).end_shape_index !== coordinates.length - 1) {
    throw Error('Incomplete route guidance');
  }
  const sections = [];
  const steps = maneuvers.map((entry, index) => {
    const start = entry.begin_shape_index, end = entry.end_shape_index;
    const mapped = valhallaManeuvers[entry.type];
    if (!mapped || !Number.isInteger(start) || !Number.isInteger(end) ||
        start < 0 || end < start || end >= coordinates.length ||
        (index > 0 && start !== maneuvers[index - 1].end_shape_index) ||
        !valhallaMetric(entry.length) || !valhallaMetric(entry.time) ||
        entry.travel_mode !== 'drive' || entry.travel_type !== vehicle) throw Error('Invalid route maneuver');
    if (entry.toll === true && end > start) sections.push({sectionType:'TOLL',startPointIndex:start,endPointIndex:end});
    const [type, modifier] = mapped;
    const names = Array.isArray(entry.street_names) ? entry.street_names.map(valhallaText).filter(Boolean).slice(0, 6) : [];
    const ramp = type === 'on ramp' || type === 'off ramp' || type === 'fork';
    const branch = ramp ? valhallaSign(entry.sign?.exit_branch_elements).split(';') : [];
    const refs = [...new Set([...names, ...branch].filter(name => /^(?:[A-Z]{1,3}\s*\d+[A-Z]?|\d+)$/i.test(name)))];
    const toward = valhallaSign(entry.sign?.exit_toward_elements);
    const exits = valhallaSign(entry.sign?.exit_number_elements);
    return {
      name:names.find(name => !refs.includes(name)) || '',
      ref:refs.join(';'),
      exits,
      destinations:toward,
      ...(junction?{junction:valhallaJunction(entry)}:{}),
      guidanceText:ramp&&!exits?valhallaText(entry.instruction):'',
      distance:entry.length * 1000, duration:entry.time,
      instruction:'',
      geometry:{type:'LineString',coordinates:coordinates.slice(start, end + 1)},
      maneuver:{type,modifier,location:coordinates[start],
        ...(type==='roundabout' && Number.isInteger(entry.roundabout_exit_count) && entry.roundabout_exit_count>0
          ? {exit:entry.roundabout_exit_count} : {})},
    };
  });
  if (steps[0].maneuver.type !== 'depart' || steps.at(-1).maneuver.type !== 'arrive') throw Error('Missing route endpoints');
  const route = {
    provider:'Valhalla', vehicle, duration:summary.time, distance:summary.length * 1000,
    geometry:{type:'LineString',coordinates}, legs:[{steps}],
    trafficSections:[], trafficCheckedAt:null, closureCheckedAt:null, tollEstimate:null,
  };
  const tollInput = {
    provider:route.provider, sections,
    legs:[{points:coordinates.map(([longitude, latitude]) => ({longitude, latitude}))}],
    guidance:{instructions:steps.map((step,index) => ({
      pointIndex:maneuvers[index].begin_shape_index, street:step.name, roadNumbers:step.ref.split(';').filter(Boolean),
    }))},
  };
  return {route,tollInput};
}

async function valhallaLocalTolls(input, estimateTolls) {
  const unavailable = {status:'unavailable',currency:'MYR',vehicleClass:1,amount:null,items:[],
    basis:'local-fares',note:'Local Class 1 fares include published LLM and operator data. Missing fares do not mean toll-free.'};
  if (!input.sections.length) return unavailable;
  try {
    const estimate = await estimateTolls(input);
    return Number.isFinite(estimate?.amount) && estimate.amount > 0
      ? {...estimate,status:'partial',basis:unavailable.basis,note:unavailable.note}
      : unavailable;
  } catch {
    return unavailable;
  }
}

export async function planValhallaRoute(env, body, estimateTolls,junction=false) {
  const endpoint = valhallaEndpoint(env);
  const vehicle = body.vehicle || 'car';
  const fallback = vehicle === 'car' && !body.avoidTolls;
  const json = (data, status=200) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
  const unavailable = (error, status=502) => json({error,allowBasic:fallback},status);
  if (!endpoint) return unavailable('Valhalla is unavailable on this site.',503);

  const costing = vehicle === 'motorcycle' ? 'motorcycle' : 'auto';
  const obstacles = globalThis.LapanRoadRestrictions.list();
  const payload = {
    locations:[body.from,body.to].map(([lon,lat]) => ({lat,lon})),
    costing, units:'kilometers', ...(junction?{turn_lanes:true}:{}), alternates:body.alternatives ? 2 : 0,
    costing_options:{[costing]:{use_ferry:0,...(body.avoidTolls ? {use_tolls:0,exclude_tolls:true} : {})}},
    ...(obstacles.length ? {exclude_polygons:obstacles.map(({west,east,south,north}) =>
      [[west,south],[east,south],[east,north],[west,north],[west,south]])} : {}),
  };
  const key = endpoint.href + JSON.stringify(payload);
  const now = Date.now();
  const cached = valhallaCache.get(key);
  if (!body.refresh && cached && now-cached.at < (body.purpose==='rerouting' ? 30000 : 120000)) return json(cached.data);
  if (valhallaPending.has(key)) return (await valhallaPending.get(key)).clone();
  if (now < valhallaPauseUntil || valhallaPending.size >= 2) return unavailable('Valhalla routing is busy. Try again shortly.',429);

  const work = (async () => {
    try {
      const fetchTrip = (options,timeout) => fetch(endpoint.href, {
        method:'POST', headers:{'Content-Type':'application/json','X-Client-Id':env.LAPAN_CLIENT_ID||'lapan-navigation'},
        body:JSON.stringify(options), signal:AbortSignal.timeout(timeout), redirect:'manual',
      });
      const upstream = await fetchTrip(payload,9500);
      // Workers do not implement redirect:'error'. Do not forward route coordinates.
      if (upstream.status >= 300 && upstream.status < 400) {
        console.warn('Valhalla upstream returned a redirect',upstream.status);
        return unavailable('Valhalla routing is temporarily unavailable.');
      }
      if (upstream.status === 429) {
        valhallaPauseUntil = Date.now() + Math.max(30, Math.min(300, Number(upstream.headers.get('Retry-After')) || 60))*1000;
        return unavailable('Valhalla is temporarily rate limited.',429);
      }
      if (upstream.status >= 500) {
        console.warn('Valhalla upstream returned HTTP',upstream.status);
        return unavailable('Valhalla routing is temporarily unavailable.');
      }
      const data = await upstream.json();
      if (!upstream.ok) {
        if (data.error_code === 442 || data.error_code === 443) return json({error:'Valhalla found no route between these points.',allowBasic:false},422);
        return unavailable('Valhalla could not process the route request.');
      }
      const routes = [];
      let rejected = false, blockedDelima = false, blockedSouth = false;
      async function collectRoutes(data) {
        const trips = [data.trip,...(Array.isArray(data.alternates) ? data.alternates.slice(0,2).map(item => item?.trip) : [])];
        for (const trip of trips) {
          const summary = trip?.summary;
          if (summary?.has_ferry === true || (body.avoidTolls && summary?.has_toll !== false)) {
            rejected = true;
            continue;
          }
          try {
            const {route,tollInput} = normalizeValhallaTrip(trip,vehicle,junction);
            if (globalThis.LapanRoadRestrictions.blockedDelimaThrough?.(route.geometry.coordinates)) blockedDelima = true;
            if (globalThis.LapanRoadRestrictions.blockedDelimaSouthbound?.(route.geometry.coordinates)) blockedSouth = true;
            if (globalThis.LapanRoadRestrictions.blocked(route.geometry.coordinates) ||
                (body.avoidTolls && tollInput.sections.length)) {
              rejected = true;
              continue;
            }
            if (vehicle === 'car' && !body.avoidTolls) route.tollEstimate = await valhallaLocalTolls(tollInput,estimateTolls);
            routes.push(route);
          } catch {
            // A malformed alternate cannot invalidate another usable route.
          }
        }
      }
      await collectRoutes(data);
      if (!routes.length && (blockedDelima||blockedSouth)) {
        const restrictions=globalThis.LapanRoadRestrictions;
        const exits=[...(blockedDelima?[restrictions.delimaRetryArea]:[]),...(blockedSouth?[restrictions.delimaSouthRetryArea]:[])].map(({west,east,south,north})=>[[west,south],[east,south],[east,north],[west,north],[west,south]]);
        try {
          const retry = await fetchTrip({...payload,exclude_polygons:[...(payload.exclude_polygons||[]),...exits]},5000);
          if (retry.ok) await collectRoutes(await retry.json());
          if (retry.status === 429) valhallaPauseUntil = Date.now() + Math.max(30, Math.min(300, Number(retry.headers.get('Retry-After')) || 60))*1000;
        } catch {
          // Keep the restriction in effect if the provider retry fails.
        }
      }
      if (!routes.length && rejected) return json({error:body.avoidTolls
        ? 'Valhalla found no route that it could verify avoids mapped tolls. Try Faster or change the start or destination.'
        : 'Valhalla found no usable route avoiding ferries and reported restrictions.',allowBasic:false},422);
      if (!routes.length) return unavailable('Valhalla returned incomplete route guidance.');
      const result = {code:'Ok',source:'Valhalla',routes};
      valhallaCache.set(key,{at:Date.now(),data:result});
      if (valhallaCache.size > 16) valhallaCache.delete(valhallaCache.keys().next().value);
      return json(result);
    } catch (error) {
      const reason = ['AbortError','TimeoutError'].includes(error?.name) ? 'timeout'
        : error instanceof SyntaxError ? 'invalid JSON' : 'network failure';
      console.warn('Valhalla request failed:',reason);
      return unavailable('Valhalla routing is temporarily unavailable.');
    }
  })();
  valhallaPending.set(key,work);
  try {
    return (await work).clone();
  } finally {
    valhallaPending.delete(key);
  }
}

// Staging-only display matching: keep the authoritative TomTom shape untouched.
// Bound sample count, distance, latency, and request rate; reject divergent traces.
const hybridDistance=(a,b)=>111320*Math.hypot((b[0]-a[0])*Math.cos(a[1]*Math.PI/180),b[1]-a[1]);
function hybridMeasures(points){
 const offsets=[0];
 for(let i=1;i<points.length;i++)offsets.push(offsets[i-1]+hybridDistance(points[i-1],points[i]));
 return offsets;
}
function hybridSamples(points,offsets,spacing=10,maxPoints=6000){
 const out=[points[0]];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],count=Math.ceil((offsets[i]-offsets[i-1])/spacing);
  for(let j=1;j<=count;j++){
   if(out.length>=maxPoints)return null;
   out.push(j===count?b:[a[0]+(b[0]-a[0])*j/count,a[1]+(b[1]-a[1])*j/count]);
  }
 }
 return out;
}
// Trace matching works best on a continuous, reasonably spaced set of samples.
// Simplify near-collinear vertices within 1.2 m, preserve bends and endpoints,
// then sample long straight sections at intervals of no more than 25 m.
// Only the request input is simplified; the original geometry is never changed.
function hybridTrace(points){
 const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
 while(stack.length){
  const [first,last]=stack.pop(),a=points[first],b=points[last],cos=Math.cos(a[1]*Math.PI/180),dx=(b[0]-a[0])*cos,dy=b[1]-a[1];
  let farthest=1.2,index=-1;
  for(let i=first+1;i<last;i++){
   const x=(points[i][0]-a[0])*cos,y=points[i][1]-a[1],t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
   const distance=Math.hypot(x-t*dx,y-t*dy)*111320;
   if(distance>farthest){farthest=distance;index=i}
  }
  if(index!==-1){keep.add(index);stack.push([first,index],[index,last]);}
 }
 const simplified=[...keep].sort((a,b)=>a-b).map(i=>points[i]);
 return hybridSamples(simplified,hybridMeasures(simplified),25,1800);
}
function hybridProject(point,coords,offsets,expected,minAlong,maxAlong){
 let low=0,high=offsets.length-1;
 while(low+1<high){const mid=(low+high)>>1;if(offsets[mid]<minAlong)low=mid;else high=mid}
 let best=null;
 const cos=Math.cos(point[1]*Math.PI/180);
 for(let i=low;i<coords.length-1&&offsets[i]<=maxAlong;i++){
  const a=coords[i],b=coords[i+1],span=offsets[i+1]-offsets[i];
  if(span<=0||offsets[i+1]<minAlong)continue;
  const x=(a[0]-point[0])*cos,y=a[1]-point[1],dx=(b[0]-a[0])*cos,dy=b[1]-a[1];
  const minT=Math.max(0,(minAlong-offsets[i])/span),maxT=Math.min(1,(maxAlong-offsets[i])/span);
  if(minT>maxT)continue;
  const t=Math.max(minT,Math.min(maxT,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
  const distance=Math.hypot(x+t*dx,y+t*dy)*111320,along=offsets[i]+t*span;
  if(!best||distance<best.distance-0.2||Math.abs(distance-best.distance)<=0.2&&Math.abs(along-expected)<Math.abs(best.along-expected))best={distance,along};
 }
 return best;
}
function validateHybridGeometry(original,matched,diagnostic={}){
 const fail=reason=>(diagnostic.reason=reason,null);
 if(original.length<2||matched.length<2||original.length>1800||matched.length>2500)return fail('shape-size');
 const originalOffsets=hybridMeasures(original),matchedOffsets=hybridMeasures(matched),total=originalOffsets.at(-1),otherTotal=matchedOffsets.at(-1);
 if(total<30||total>25000)return fail('route-size');
 if(Math.abs(total-otherTotal)>5+total*.03)return fail('length-difference');
 if(hybridDistance(original[0],matched[0])>12||hybridDistance(original.at(-1),matched.at(-1))>12)return fail('endpoint-offset');
 function projectPath(from,fromOffsets,to,toOffsets){
  const result=[0],end=fromOffsets.at(-1),target=toOffsets.at(-1);
  for(let i=1;i<from.length-1;i++){
   // Follow the previous validated progress, instead of assuming length changes
   // are uniformly distributed over the entire route. Prevent jumping ahead
   // at intersections, while still requiring each sample to be within 18 m.
   const last=result.at(-1),step=fromOffsets[i]-fromOffsets[i-1],expected=last+step*target/end;
   const match=hybridProject(from[i],to,toOffsets,expected,Math.max(0,last-.5),Math.min(target,last+step+18));
   if(!match||match.distance>18)return null;
   result.push(Math.max(last,match.along));
  }
  if(target-result.at(-1)>end-fromOffsets.at(-2)+18)return null;
  result.push(target);
  return result;
 }
 const originalSamples=hybridSamples(original,originalOffsets),display=hybridSamples(matched,matchedOffsets);
 if(!originalSamples||!display)return fail('shape-size');
 const displayOffsets=projectPath(display,hybridMeasures(display),original,originalOffsets);
 if(!displayOffsets||!projectPath(originalSamples,hybridMeasures(originalSamples),matched,matchedOffsets))return fail('path-divergence');
 if(globalThis.LapanRoadRestrictions.blocked(display)||globalThis.LapanRoadRestrictions.blockedDelimaThrough?.(display))return fail('local-restriction');
 return {displayGeometry:{type:'LineString',coordinates:display},displayOffsets};
}
// Use the raw route at protected joins, gradually transitioning to the match
// only on the unprotected side. Never shift any protected vertex.
function hybridPointAt(points,offsets,distance){
 if(distance<=0)return points[0];if(distance>=offsets.at(-1))return points.at(-1);
 let low=0,high=offsets.length-1;
 while(low+1<high){const mid=(low+high)>>1;if(offsets[mid]<=distance)low=mid;else high=mid}
 const span=offsets[high]-offsets[low],t=span?(distance-offsets[low])/span:0;
 return [points[low][0]+(points[high][0]-points[low][0])*t,points[low][1]+(points[high][1]-points[low][1])*t];
}
function protectHybridJoins(original,mapped,joinStart,joinEnd){
 if(!joinStart&&!joinEnd)return mapped;
 const rawOffsets=hybridMeasures(original),total=rawOffsets.at(-1),offsets=mapped.displayOffsets;
 const coords=mapped.displayGeometry.coordinates.map((point,i)=>{
  const progress=offsets[i],distance=Math.min(joinStart?progress:Infinity,joinEnd?total-progress:Infinity);
  const weight=Math.max(0,Math.min(1,(distance-6)/24));
  if(weight===1)return point;
  const raw=hybridPointAt(original,rawOffsets,progress);
  return [raw[0]+(point[0]-raw[0])*weight,raw[1]+(point[1]-raw[1])*weight];
 });
 // Revalidate the blended approach, including both directions; preserve
 // the already validated canonical distance mapping for rendering.
 if(!validateHybridGeometry(original,coords))return null;
 return {...mapped,displayGeometry:{type:'LineString',coordinates:coords}};
}
function mergeHybridSections(coords,offsets,parts){
 const display=[],mappedOffsets=[];
 function append(point,offset){
  const last=display.at(-1);
  if(last&&last[0]===point[0]&&last[1]===point[1]&&mappedOffsets.at(-1)===offset)return;
  display.push(point);mappedOffsets.push(offset);
 }
 let cursor=0;
 for(const {start,end,mapped} of parts.slice().sort((a,b)=>a.start-b.start)){
  for(let i=cursor;i<start;i++)append(coords[i],offsets[i]);
  const local=mapped.displayGeometry.coordinates;
  for(let i=0;i<local.length;i++){
   const progress=i===local.length-1?offsets[end]:Math.min(offsets[end],offsets[start]+mapped.displayOffsets[i]);
   append(local[i],progress);
  }
  cursor=end+1;
 }
 for(let i=cursor;i<coords.length;i++)append(coords[i],offsets[i]);
 if(display.length>6000||mappedOffsets[0]!==0||mappedOffsets.at(-1)!==offsets.at(-1)||mappedOffsets.some((v,i)=>i&&v<mappedOffsets[i-1]))return null;
 if(globalThis.LapanRoadRestrictions.blocked(display)||globalThis.LapanRoadRestrictions.blockedDelimaThrough?.(display))return null;
 return {displayGeometry:{type:'LineString',coordinates:display},displayOffsets:mappedOffsets};
}
let hybridBusy=false,hybridNext=0;
async function matchHybridSection(env,endpoint,coords,body,deadline){
 const fallback=alignmentReason=>({geometryAlignment:'fallback',alignmentReason});
 const trace=hybridTrace(coords);if(!trace||trace.length<2)return fallback('trace-size');
 if(Date.now()>=deadline)return fallback('timeout');
 if(Date.now()<Math.max(hybridNext,valhallaPauseUntil)||valhallaPending.size)return fallback('busy');
 hybridNext=Date.now()+1500;
 try{
  const options={shape:trace.map(([lon,lat])=>({lat,lon})),shape_match:'map_snap',costing:'auto',units:'kilometers',trace_options:{search_radius:30,gps_accuracy:8},...(body.avoidTolls?{costing_options:{auto:{use_tolls:0}}}:{})};
  const response=await fetch(endpoint.href,{method:'POST',headers:{'Content-Type':'application/json','X-Client-Id':env.LAPAN_CLIENT_ID||'lapan-navigation'},body:JSON.stringify(options),redirect:'manual',signal:AbortSignal.timeout(Math.max(1,deadline-Date.now()))});
  if(response.status===429){hybridNext=Date.now()+Math.max(30000,Math.min(300000,(Number(response.headers.get('Retry-After'))||60)*1000));return fallback('rate-limited')}
  if(response.status>=300&&response.status<400)return fallback('redirect');
  if(!response.ok)return fallback(response.status>=500?'service-error':'trace-rejected');
  const raw=await response.text();if(raw.length>1000000)return fallback('response-size');
  const trip=JSON.parse(raw).trip;
  if(trip?.status!==0||trip.legs?.length!==1)return fallback('invalid-trip');
  if(trip.summary?.has_ferry===true||(body.avoidTolls&&trip.summary?.has_toll!==false))return fallback('unverified');
  const diagnostic={};
  const mapped=validateHybridGeometry(coords,decodeValhallaShape(trip.legs[0].shape),diagnostic);
  return mapped?{...mapped,geometryAlignment:'matched',alignmentReason:null}:fallback(diagnostic.reason||'path-divergence');
 }catch(error){return fallback(['TimeoutError','AbortError'].includes(error?.name)?'timeout':'unavailable')}
}
async function alignTomTomGeometry(env,route,body,protectedRanges=[],budget={}){
 const fallback=alignmentReason=>({geometryAlignment:'fallback',alignmentReason});
 if(!['production','staging'].includes(env.LAPAN_ENVIRONMENT)||body.vehicle==='motorcycle')return fallback('ineligible');
 const coords=route.geometry.coordinates,offsets=hybridMeasures(coords),total=offsets.at(-1);
 if(coords.length>1800)return fallback('shape-size');
 if(total>25000||total<30)return fallback('route-size');
 const endpoint=valhallaEndpoint(env);
 if(!endpoint)return fallback('not-configured');
 const deadline=budget.deadline||Date.now()+3500;
 if(budget.deadline&&!hybridBusy&&!valhallaPending.size){const wait=Math.max(0,hybridNext-Date.now());if(wait<=1500&&deadline-Date.now()-wait>=900&&wait)await new Promise(resolve=>setTimeout(resolve,wait+5));}
 if(Date.now()>=deadline||budget.deadline&&deadline-Date.now()<900)return fallback('junction-budget');
 if(hybridBusy||Date.now()<Math.max(hybridNext,valhallaPauseUntil)||valhallaPending.size)return fallback('busy');
 endpoint.pathname=endpoint.pathname.replace(/\/route$/,'/trace_route');
 hybridBusy=true;
 try{
  if(!protectedRanges.length)return await matchHybridSection(env,endpoint,coords,body,deadline);
  // The corrected sections are excluded from the trace entirely. Prioritize
  // the first eligible section, then at most one other under the same timeout.
  const candidates=[];let cursor=0;
  for(const {start,end} of protectedRanges){
   if(!Number.isInteger(start)||!Number.isInteger(end)||start<cursor||end<=start||end>=coords.length)return fallback('local-correction');
   if(start>cursor)candidates.push({start:cursor,end:start});
   cursor=end;
  }
  if(cursor<coords.length-1)candidates.push({start:cursor,end:coords.length-1});
  const eligible=candidates.filter(({start,end})=>offsets[end]-offsets[start]>=30);
  if(!eligible.length)return fallback('local-correction');
  const first=eligible[0],second=eligible.slice(1).sort((a,b)=>(offsets[b.end]-offsets[b.start])-(offsets[a.end]-offsets[a.start]))[0];
  const parts=[];let firstReason='local-correction',startReason=first.start===0?null:'local-correction';
  for(const section of [first,budget.maxSections===1?null:second].filter(Boolean)){
   if(section!==first){
    // No additional waiting past the existing route-planning budget, no
    // retry after a rate limit, and keep at least 1.2 s for the second request.
    const wait=Math.max(0,hybridNext-Date.now());
    if(wait>1500||deadline-Date.now()-wait<1200||valhallaPending.size)break;
    if(wait)await new Promise(resolve=>setTimeout(resolve,wait+5));
   }
   const {start,end}=section,original=coords.slice(start,end+1);
   const result=await matchHybridSection(env,endpoint,original,body,deadline);
   const mapped=result.geometryAlignment==='matched'?protectHybridJoins(original,result,start>0,end<coords.length-1):null;
   const reason=mapped?null:result.alignmentReason||'protected-join';
   if(section===first){firstReason=reason;if(start===0)startReason=reason;}
   if(mapped)parts.push({...section,mapped});
   if(['rate-limited','busy','timeout','service-error','redirect','unavailable'].includes(reason))break;
  }
  if(!parts.length)return fallback(firstReason||'local-correction');
  const merged=mergeHybridSections(coords,offsets,parts);
  if(!merged)return fallback('protected-join');
  return {...merged,geometryAlignment:'partial',alignmentReason:'local-correction',
   alignmentCoverage:Math.min(99,Math.round(100*parts.reduce((sum,{start,end})=>sum+offsets[end]-offsets[start],0)/total)),
   alignmentStartMatched:parts.some(({start})=>start===0),alignmentStartReason:startReason};
 }catch{return fallback('unavailable')}finally{hybridBusy=false;}
}
