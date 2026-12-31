// Optional Cloudflare edge binding plus a persistent cross-isolate safety net.
// No raw IP addresses, destinations, report keys, or user agents are persisted.
const limitedRoutes=new Set(['/api/route','/api/routing-config','/api/place-search','/api/map-link','/api/traffic-eta','/api/visit','/api/navigation-engagement','/api/reports/direction','/api/nearby']);
const securityPolicies={
 '/api/route':             {methods:['POST'],per:45,day:10000,bytes:4096,basic:true},
 '/api/routing-config':   {methods:['GET','HEAD'],per:120,day:20000},
 '/api/traffic-eta':      {methods:['POST'],per:60,day:15000,bytes:1048576,basic:true},
 '/api/place-search':     {methods:['POST'],per:90,day:10000,bytes:4800},
 '/api/map-link':         {methods:['POST'],per:20,day:3000,bytes:1024},
 '/api/nearby':           {methods:['GET'],per:90,day:12000},
 '/api/prayer-search':    {methods:['POST'],per:90,day:12000,bytes:4800},
 '/api/route-weather':    {methods:['GET','POST'],per:60,day:12000,bytes:16384},
 '/api/plus-fare':        {methods:['GET'],per:60,day:10000},
 '/api/fuel-prices':      {methods:['GET'],per:60,day:10000},
 '/api/cameras':         {methods:['GET','HEAD'],per:120,day:20000},
 '/api/visit':           {methods:['POST'],per:120,day:50000,bytes:2048},
 '/api/navigation-engagement': {methods:['POST'],per:120,day:50000,bytes:880},
 '/api/statistics':      {methods:['GET'],per:120,day:20000},
 '/api/reports':         {methods:['GET'],per:120,day:50000},
 'reports-write':        {methods:['POST'],per:8,day:2500,bytes:1024,actorDay:100},
 '/api/reports/vote':     {methods:['POST'],per:20,day:5000,bytes:1024,actorDay:250},
 '/api/reports/direction':{methods:['POST'],per:5,day:500,bytes:4096,actorDay:40},
 '/api/reports/cleanup':  {methods:['GET'],per:3,day:300},
 '/api/share':           {methods:['POST'],per:15,day:2500,bytes:2048},
 'satellite':            {methods:['GET'],per:360,day:60000},
 'share-read':           {methods:['GET','HEAD'],per:120,day:25000},
};
const guardReady=new WeakMap(),guardCleanup=new WeakMap(),guardDenied=new Map();
let guardHmacSalt,guardHmacKey;
const guardEncoder=new TextEncoder();
function guardPolicy(request){
 const path=new URL(request.url).pathname;
 let group=path;
 if(path==='/api/reports'&&request.method==='POST')group='reports-write';
 else if(path.startsWith('/satellite/esri/'))group='satellite';
 else if(path.startsWith('/s/')||path.startsWith('/l/'))group='share-read';
 const policy=Object.hasOwn(securityPolicies,group)?securityPolicies[group]:null;
 return policy?.methods.includes(request.method)?{group,policy}:null;
}
function guardResponse(status,seconds=60,basic=false){
 const data={error:status===413?'Request too large.':status===403?'Cross-site request not allowed.':status===429?'Service busy. Please retry shortly.':'Security service temporarily unavailable. Please retry shortly.'};
 if(status===429||status===503){data.retryAfterSeconds=seconds;if(basic)data.allowBasic=true}
 return Response.json(data,{status,headers:{'Cache-Control':'private, no-store',...(status===429||status===503?{'Retry-After':String(seconds)}:{})}});
}
async function guardIpKey(request,env,day){
 // CF-Connecting-IP is provided by the trusted hosting edge, not X-Forwarded-For.
 // Unknown clients share a bounded bucket. Per-day HMAC makes identifiers unlinkable.
 const ip=(request.headers.get('cf-connecting-ip')||'anonymous').slice(0,128);
 const salt=env.SECURITY_RATE_LIMIT_SALT;
 if(typeof salt!=='string'||salt.length<32)throw Error('Security salt is not configured');
 if(guardHmacSalt!==salt){guardHmacKey=crypto.subtle.importKey('raw',guardEncoder.encode(salt),{name:'HMAC',hash:'SHA-256'},false,['sign']);guardHmacSalt=salt}
 const bytes=await crypto.subtle.sign('HMAC',await guardHmacKey,guardEncoder.encode('rate-v1:'+day+':'+ip));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
async function guardDbReady(db){
 if(!guardReady.has(db)){
  const init=(async()=>{
   await db.prepare('CREATE TABLE IF NOT EXISTS security_rate_buckets (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL)').run();
   await db.prepare('CREATE INDEX IF NOT EXISTS security_rate_expiry ON security_rate_buckets(expires)').run();
  })();
  guardReady.set(db,init);
  init.catch(()=>guardReady.delete(db));
 }
 await guardReady.get(db);
}
async function guardConsume(db,bucket,limit,expires,now){
 const deniedUntil=guardDenied.get(bucket);
 if(deniedUntil>now)return false;
 const row=await db.prepare('INSERT INTO security_rate_buckets(bucket,hits,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits').bind(bucket,expires,limit).first();
 if(row&&Number(row.hits)>=1)return true;
 guardDenied.set(bucket,expires);
 if(guardDenied.size>4096)guardDenied.delete(guardDenied.keys().next().value);
 return false;
}
async function guardCheckBody(request,max){
 if(!max||!request.body)return true;
 const declared=Number(request.headers.get('content-length'));
 if(Number.isFinite(declared)&&declared>max)return false;
 // Inspect a clone to leave original headers, body and Cloudflare metadata intact.
 // Cancel the cloned branch without waiting on the original tee.
 const reader=request.clone().body.getReader();let bytes=0;
 try{for(;;){const {value,done}=await reader.read();if(done)return true;bytes+=value.byteLength;if(bytes>max){reader.cancel().catch(()=>{});return false}}}
 catch{return false}
 finally{try{reader.releaseLock()}catch{}}
}
async function guardPersistent(request,env,now){
 const selected=guardPolicy(request);
 if(!selected)return null;
 const {group,policy}=selected;
 const path=new URL(request.url);
 if(request.method==='POST'&&(request.headers.get('sec-fetch-site')==='cross-site'||(request.headers.get('origin')&&request.headers.get('origin')!==path.origin)))return guardResponse(403);
 if(policy.bytes&&Number(request.headers.get('content-length'))>policy.bytes)return guardResponse(413);
 const db=env.DB;
 if(!db)return guardResponse(503,30,policy.basic);
 try{
  const day=Math.floor(now/86400),dayEnd=(day+1)*86400;
  const duration=policy.window||60,windowEnd=(Math.floor(now/duration)+1)*duration,client=await guardIpKey(request,env,day);
  await guardDbReady(db);
  // An indexed periodic sweep of expired pseudonymous counters; no IP stored.
  if((guardCleanup.get(db)||0)<=now){
   guardCleanup.set(db,now+600);
   try{await db.prepare('DELETE FROM security_rate_buckets WHERE expires<=?').bind(now).run()}
   catch{guardCleanup.delete(db)}
  }
  if(!await guardConsume(db,'client:'+group+':'+windowEnd+':'+client,policy.per,windowEnd,now))return guardResponse(429,Math.max(1,windowEnd-now),policy.basic);
  if(policy.actorDay&&!await guardConsume(db,'actor-day:'+group+':'+day+':'+client,policy.actorDay,dayEnd,now))return guardResponse(429,Math.max(1,dayEnd-now),policy.basic);
  if(!await guardCheckBody(request,policy.bytes))return guardResponse(413);
  if(!await guardConsume(db,'site-day:'+group+':'+day,policy.day,dayEnd,now))return guardResponse(429,Math.max(1,dayEnd-now),policy.basic);
  return null;
 }catch{
  // Fail safely: existing cars can use supported basic routing fallback; no
  // costly upstream traffic or community write escapes a broken limiter.
  return guardResponse(503,30,policy.basic);
 }
}
export async function edgeLimited(request,env){
 // Old optional edge binding remains compatible; the staging persistent guard
 // is enabled explicitly at deployment, with its salt held in hosting secrets.
 const limiter=env?.RATE_LIMITER,path=new URL(request.url).pathname;
 if(limiter&&typeof limiter.limit==='function'&&limitedRoutes.has(path)){
  try{
   const ip=request.headers.get('cf-connecting-ip')||'anonymous',result=await limiter.limit({key:path+':'+ip});
   if(result&&result.success===false)return guardResponse(429,60);
  }catch{/* Persistent guard still runs if configured. */}
 }
 if(env?.SECURITY_GUARD_ENABLED==='true')return guardPersistent(request,env,Math.floor(Date.now()/1000));
 return null;
}
