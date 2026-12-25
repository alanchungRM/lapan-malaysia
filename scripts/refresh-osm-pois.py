"""Conservative refresh of a legacy mixed-source POI index using an OSM PBF.
Keeps unidentified legacy records intact; no unsupported deletion by name.
Run: python refresh-pois.py REPO PBF OUTPUT
"""
import sys, pathlib, gzip, json, base64, collections, re, unicodedata, math, importlib.util
import osmium
from shapely.geometry import Point,shape,Polygon,MultiPolygon
from shapely.ops import unary_union
from shapely.prepared import prep
repo,pbf,out=map(pathlib.Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
reader=osmium.io.Reader(str(pbf)); stamp=reader.header().get('osmosis_replication_timestamp');reader.close()
assert stamp
def read(p): return json.loads(p.read_text())
def write(p,x): p.write_text(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n')
def norm(v): return ''.join(c for c in unicodedata.normalize('NFKD',v.casefold()) if c.isalnum())
def dist(a,b,c,d): return math.hypot((a-c)*111320,(b-d)*111320*math.cos(math.radians(a)))
regions=read(repo/'data/malaysia-boundary.json')['regions']
boundary=prep(unary_union([MultiPolygon([(rings[0],rings[1:]) for rings in polys]) for polys in regions.values()]))
meta=read(repo/'worker/poi-data.json')
with gzip.open(repo/'worker/poi-blocks.json.gz','rt') as f: blocks=json.load(f)
rows=[]; lookup=collections.defaultdict(list)
for block in blocks.values():
 for row in json.loads(gzip.decompress(base64.b64decode(block))):
  rows.append(row)
  lookup[norm(row[0])].append((row[1],row[2]))
assert len(rows)==meta['count']; initial=len(rows);del blocks
directories={p:read(repo/'data'/p) for p in ('quick-stops-directory.json','quick-stops-extra.json')}
quick={k:v for d in directories.values() for k,v in d['categories'].items()}
ql={k:collections.defaultdict(list) for k in quick}
for k,rr in quick.items():
 for n,y,x,*a in rr: ql[k][norm(n)].append((y,x))
cats=('amenity','shop','tourism','healthcare','leisure','office','craft','historic')
excluded={'parking_space','bench','waste_basket','waste_disposal','recycling','toilets','bicycle_parking','vending_machine','street_cabinet','post_box','drinking_water','yes','no'}
def category(t):
 a,s,h,l,tm,w=t.get('amenity'),t.get('shop'),t.get('healthcare'),t.get('leisure'),t.get('tourism'),t.get('highway')
 return [k for k,ok in {
 'petrol':a=='fuel','shopping':s=='mall','rest':w in ('rest_area','services'),
 'ev':a=='charging_station','food':a in ('restaurant','fast_food','food_court'),
 'parking':a=='parking' and t.get('parking') not in ('private','street_side','lane') and t.get('access')!='customers',
 'groceries':s in ('supermarket','convenience','greengrocer'),'coffee':a=='cafe','pharmacy':a=='pharmacy' or s=='chemist' and h=='pharmacy',
 'medical':a in ('hospital','clinic','doctors') or h in ('hospital','clinic','doctor'),
 'hotels':tm in ('hotel','motel','guest_house','hostel'),'parks':l in ('park','garden') and t.get('access')!='customers',
 'crisis':a in ('police','fire_station')}.items() if ok]
def names(t): return list(dict.fromkeys(x.strip()[:180] for x in (t.get('name'),t.get('name:ms'),t.get('name:en'),t.get('name:zh'),t.get('official_name')) if x and x.strip()))
def prayer(t): return t.get('amenity')=='place_of_worship' and t.get('religion')=='muslim'
def acceptable(t): return t.get('access') not in ('private','no') and not any(t.get(k)=='yes' for k in ('disused','abandoned','demolished','proposed','construction'))
def eligible(t): return any(t.get(k) and t.get(k) not in excluded for k in cats)
spec=importlib.util.spec_from_file_location('prayer',repo/'scripts/extract-prayer-places.py'); pm=importlib.util.module_from_spec(spec);spec.loader.exec_module(pm)
prayers={};counts=collections.Counter(); added=collections.Counter(); ids={}; oldpr=read(repo/'data/prayer-places-my.json'); overrides=read(repo/'data/prayer-place-overrides.json')
class Scan(osmium.SimpleHandler):
 def __init__(self): super().__init__();self.fac=osmium.geom.GeoJSONFactory()
 def accept(self,t): return acceptable(t) and (prayer(t) or (names(t) and (eligible(t) or category(t))))
 def keep(self,kind,ident,t,y,x):
  if not all(map(math.isfinite,(y,x))) or t.get('addr:country','MY').upper() not in ('MY','MYS','MALAYSIA') or not boundary.covers(Point(x,y)):return
  y,x=round(y,6),round(x,6); ident=f'{kind}/{ident}'
  if prayer(t): prayers[ident]=pm.record(kind,ident.split('/')[1],t,y,x)
  ns=names(t)
  if not ns:return
  name=ns[0];street=' '.join(filter(None,[t.get('addr:housenumber'),t.get('addr:street')]))[:200]; city=(t.get('addr:city') or t.get('addr:town') or t.get('addr:village') or '')[:120];postcode=(t.get('addr:postcode') or '')[:20];region=(t.get('addr:state') or '')[:100]
  row=[name,y,x,street,city,postcode,region]
  if eligible(t) or category(t):
   counts['named_osm_objects']+=1
   if not any(dist(y,x,a,b)<=100 for n in ns for a,b in lookup.get(norm(n),())):
    rows.append(row);lookup[norm(name)].append((y,x));ids[ident]=row;counts['search_added']+=1
  for k in category(t):
   if any(dist(y,x,a,b)<=100 for n in ns for a,b in ql[k].get(norm(n),())):continue
   quick[k].append([name,y,x,', '.join(filter(None,(street,city)))[:200]])
   ql[k][norm(name)].append((y,x));added[k]+=1
 def node(self,n):
  if self.accept(n.tags) and n.location.valid():self.keep('node',n.id,n.tags,n.location.lat,n.location.lon)
 def way(self,w):
  if not self.accept(w.tags):return
  try:
   g=shape(json.loads(self.fac.create_linestring(w)));p=Polygon(g).representative_point() if g.is_ring else g.interpolate(.5,normalized=True);self.keep('way',w.id,w.tags,p.y,p.x)
  except (RuntimeError,ValueError):counts['invalid_geometry']+=1
 def area(self,a):
  if a.from_way() or not self.accept(a.tags):return
  try:
   p=shape(json.loads(self.fac.create_multipolygon(a))).representative_point();self.keep('relation',a.orig_id(),a.tags,p.y,p.x)
  except (RuntimeError,ValueError):counts['invalid_geometry']+=1
print('Loaded legacy',initial, 'OSM date',stamp,flush=True)
s=Scan();s.apply_file(str(pbf),locations=True,idx='flex_mem')
print('Scan finished',dict(counts),dict(added),flush=True)
old={p['id']:p for p in oldpr['places']}
for override in overrides:
 i=override['id']; p=prayers.get(i)
 if p and abs(p['lat']-override['expectedPoint'][0])<.0001 and abs(p['lon']-override['expectedPoint'][1])<.0001:
  p.update({k:override[k] for k in ('name','address','aliases','nameSource','listingSource')})
 elif i in old: prayers[i]=old[i];counts['manual_prayer_preserved']+=1
assert len(prayers)>len(old)*.9 and len(rows)>=initial and counts['search_added']>0
oldpr.update(dataAsOf=stamp,places=sorted(prayers.values(),key=lambda p:p['id']))
write(out/'prayer-places-my.json',oldpr)
release=meta['release']+' + OSM '+stamp[:10]
for p,d in directories.items():
 d['release']=release;write(out/p,d)
with gzip.open(out/'places-my.json.gz','wt',encoding='utf-8') as f:json.dump(dict(release=release,bbox=meta['bbox'],coverage=meta['coverage'],rows=rows),f,ensure_ascii=False,separators=(',',':'))
with gzip.open(out/'osm-added-by-id.json.gz','wt',encoding='utf-8') as f:json.dump(dict(dataAsOf=stamp,places=ids),f,ensure_ascii=False,separators=(',',':'))
result=dict(dataAsOf=stamp,legacy_count=initial,new_search_count=len(rows),counts=dict(counts),quick_added=dict(added),quick_totals={k:len(v) for k,v in quick.items()},prayer_old=len(old),prayer_new=len(prayers),prayer_added=len(prayers.keys()-old.keys()),prayer_removed=len(old.keys()-prayers.keys()))
write(out/'refresh-summary.json',result);print(json.dumps(result,indent=2),flush=True)
