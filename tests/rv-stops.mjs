import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const code = await readFile('dist/server/index.js', 'utf8');
const {default: worker} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const query = (lat, lon, use) => worker.fetch(
 new Request('https://test/api/nearby?' + new URLSearchParams({kind:'rv', lat, lon, use})), {}
);

globalThis.fetch = () => { throw Error('RV stops should use bundled data'); };

const day = await query(3.16, 101.89, 'day');
assert.equal(day.status, 200);
assert.equal(day.headers.get('cache-control'), 'private, no-store');
const {items:dayItems, stayCounts:dayCounts} = await day.json();
assert.equal(dayItems[0].id, 'rv/logok');
assert.ok(dayItems.find(item => item.id === 'rv/sungai-lui').distance < 500);
assert.ok(dayItems.every(item => item.uses.includes('day')));

const overnight = await (await query(2.22, 102.18, 'overnight')).json();
assert.deepEqual(overnight.items.filter(item => item.address.endsWith(', Melaka')).map(item => item.id), ['rv/ayong-deen', 'rv/seafarer']);
const seafarer = overnight.items.find(item => item.id === 'rv/seafarer');
assert.ok(overnight.items.every(item => item.uses.includes('overnight')));
assert.match(seafarer.sourceUrl, /^https:\/\//);
assert.match(seafarer.phone, /^\+60\d+$/);
const kuchingOvernight = (await (await query(1.48, 110.28, 'overnight')).json()).items;
assert.deepEqual(kuchingOvernight.map(item => item.id), overnight.items.map(item => item.id));
assert.ok(kuchingOvernight.find(item => item.id === 'rv/sumiran').distance < 5000);
const {items:all, stayCounts} = await (await query(1.48, 110.28, 'all')).json();
assert.deepEqual(dayCounts, stayCounts);
assert.deepEqual(overnight.stayCounts, stayCounts);
assert.equal(Object.values(stayCounts).reduce((sum,count)=>sum+count,0),all.length);
assert.equal(stayCounts.dayOnly+stayCounts.both,dayItems.length);
assert.equal(stayCounts.overnightOnly+stayCounts.both,overnight.items.length);
assert.equal(stayCounts.both,dayItems.filter(item=>item.uses.includes('overnight')).length);
assert.equal(stayCounts.unconfirmed,all.filter(item=>!item.publicPlace&&!item.uses.length).length);
assert.equal(stayCounts.publicPlaces,all.filter(item=>item.publicPlace).length);
assert.equal(all.length, 56);
const publicBeaches = all.filter(item => item.publicPlace);
assert.deepEqual(publicBeaches.map(item => item.id).sort(), ['rv/pantai-kundor', 'rv/tanjung-lembah']);
assert.ok(publicBeaches.every(item => !item.phone && !item.uses.length));
assert.ok(![...dayItems, ...overnight.items].some(item => item.publicPlace));
const overnightIds = new Set(overnight.items.map(item => item.id));
for (const id of ['rv/sungai-lui', 'rv/selama-beach', 'rv/jati-frim']) assert.ok(overnightIds.has(id), id);
for (const id of ['rv/uda-sedim', 'rv/logok']) assert.ok(!overnightIds.has(id), id);
assert.deepEqual(all.slice(0, 3).map(item => item.id), ['rv/labis-sunrise', 'rv/logok', 'rv/nurjannah']);
const pending = all.find(item => item.id === 'rv/ajarr');
assert.deepEqual(pending.uses, []);
assert.ok(!dayItems.some(item => item.id === pending.id));
assert.ok(!overnightIds.has(pending.id));
for (const id of ['rv/hn-port-dickson', 'rv/ayong-deen', 'rv/orangorang']) assert.ok(overnightIds.has(id), id);
assert.equal(new Set(all.map(item => item.id)).size, all.length);
const state = item => item.address.split(',').at(-1).trim();
for (const items of [all, dayItems, overnight.items]) {
 const sorted = [...items].sort((a, b) => state(a).localeCompare(state(b), 'en-MY') || a.name.localeCompare(b.name, 'en-MY'));
 assert.deepEqual(items, sorted);
 assert.ok(items.every(item => Number.isFinite(item.distance)));
}
assert.equal((await query(3.16, 101.89, 'invalid')).status, 400);

const html = await readFile('web/index.html', 'utf8');
assert.equal([...html.matchAll(/data-stop="rv"/g)].length, 2);
assert.match(html, /id="clearRecent"[^<]*>[^<]*<\/button><\/details><details class="quick-stops"><summary>Quick stops<\/summary>/);
const css = await readFile('web/mobile.css', 'utf8');
assert.match(css, /details:is\(\.recent-settings,\.quick-stops\)>summary\{[^}]*pointer-events:auto/);
assert.match(html, /data-rv-use="all"/);
assert.match(html, /data-rv-use="day"/);
assert.match(html, /data-rv-use="overnight"/);
console.log('PASS: bundled RV stops, filter isolation, nearby lookup, cross-region visibility and both Quick Stops entry points');

const script = await (await worker.fetch(new Request('https://test/places.js'), {})).text();
const {runInNewContext} = await import('node:vm');
const browser = {};
runInNewContext(script, browser);
const directory = JSON.parse(await readFile('data/rv-stops-my.json', 'utf8'));
const places = browser.LapanPlaces;
for(const {name,lat,lon} of directory){
 const exact = places.exact(name);
 assert.ok(exact.some(([,y,x])=>y===lat&&x===lon), 'Search and Quick Stops share the pin for '+name);
}
assert.ok(places.search("D'Sungai Lui").some(([name])=>name.startsWith('D’Sungai Lui')));
assert.equal(places.search('RV campsite').length,directory.length);
assert.equal(places.exact('RV campsite').length,0);
console.log('PASS: every RV campsite is available in the bundled location search with its Quick Stops pin');

const directoryResponse=await worker.fetch(new Request('https://test/api/nearby?kind=rv&use=overnight'),{});
assert.equal(directoryResponse.status,200);
const directoryResults=(await directoryResponse.json()).items;
assert.ok(directoryResults.length&&directoryResults.every(item=>item.distance===null&&item.uses.includes('overnight')));
assert.deepEqual(directoryResults.map(item => item.id), overnight.items.map(item => item.id));
assert.equal((await worker.fetch(new Request('https://test/api/nearby?kind=rv&lat=3.1'),{})).status,400);
console.log('PASS: browse RV campsites without GPS or a destination');

const ui = await readFile('web/stops.js', 'utf8');
const storage = new Map();
const node = () => ({
 children:[],classList:{add(){},remove(){}},
 append(...children){this.children.push(...children)},
 replaceChildren(){this.children=[]},
 addEventListener(){},setAttribute(){},showModal(){this.open=true},focus(){}
});
const elements = new Map();
const getElementById = id => {
 if(!elements.has(id)) elements.set(id,node());
 return elements.get(id);
};
let confirmClear=false;
const window = {
 confirm:()=>confirmClear,
 LapanStopsContext:{allowsRv:()=>true,location(){throw Error('GPS is unavailable')}},
 addEventListener(){}
};
const navigator = {onLine:true};
const filterButtons = ['all','day','overnight'].map(rvUse=>({...node(),dataset:{rvUse}}));
const quickRvButton = {...node(),dataset:{stop:'rv'}};
const offlineApp = {
 document:{getElementById,querySelectorAll:selector=>selector==='[data-rv-use]'?filterButtons:selector==='[data-stop]'?[quickRvButton]:[],createElement:node},
 window,navigator,AbortController,URLSearchParams,
 localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
 fetch(){throw Error('Network is unavailable')}
};
runInNewContext(ui.trimEnd().slice(0,-5)+'window.renderStop=renderStop;})();',offlineApp);
const campsite = {...seafarer,entranceLat:1.49,entranceLon:110.28,accessNotes:'Use the main gate'};
window.renderStop({name:'Ordinary stop',distance:100,address:'Malaysia'},{},false,null);
assert.equal(getElementById('stopsResults').children[0].children[1].textContent,'Route here');
assert.equal(storage.size,0);
window.renderStop(campsite,{},true,null);
const results = getElementById('stopsResults');
const save = results.children[1].children[1].children[1];
const contact = results.children[1].children[0].children.find(detail=>detail.children.some(link=>link.href?.startsWith('tel:')));
assert.equal(contact.children[0].textContent,'Contact: '+campsite.phone);
assert.equal(contact.children[0].href,'tel:'+campsite.phone);
window.renderStop(pending,{},true,null);
const pendingDetails=results.children.at(-1).children[0].children;
assert.ok(pendingDetails.some(detail=>detail.textContent==='Confirm stay options with campsite'));
window.renderStop(publicBeaches[0],{},true,null);
const publicDetails=results.children.at(-1).children[0].children;
assert.ok(publicDetails.some(detail=>detail.textContent==='Public place · Check posted parking and overnight rules.'));
assert.ok(!publicDetails.flatMap(detail=>detail.children).some(link=>link.href?.startsWith('tel:')));
for(const phone of [undefined,'   ','invalid']){
 window.renderStop({...campsite,phone},{},true,null);
 const details=results.children.at(-1).children[0].children;
 const source=details.flatMap(detail=>detail.children).find(link=>link.href===campsite.sourceUrl);
 assert.ok(source,'a listing without a phone still links to its source');
 assert.ok(!details.flatMap(detail=>detail.children).some(link=>link.href?.startsWith('tel:')));
}
assert.equal(save.textContent,'Save campsite offline');
save.onclick();
save.onclick();
assert.equal(save.textContent,'Saved offline');
const saved = JSON.parse(storage.get('lapan-saved-campsites'));
assert.equal(saved.length,1);
assert.equal(saved[0].phone,campsite.phone);
assert.equal(saved[0].accessNotes,'Use the main gate');
assert.equal(saved[0].distance,undefined);
navigator.onLine=false;
getElementById('viewSavedCampsites').onclick();
assert.equal(getElementById('rvConnectionStatus').hidden,false);
assert.equal(getElementById('rvGpsStatus').hidden,true);
const row = getElementById('stopsResults').children[0];
assert.equal(row.children[0].children[3].textContent,'1.490000, 110.280000');
assert.equal(row.children[0].children[4].textContent,'Use the main gate');
assert.equal(row.children[0].children[5].children[0].href,'tel:'+campsite.phone);
assert.equal(row.children[0].children[5].children[0].textContent,'Contact: '+campsite.phone);
row.children[1].onclick();
assert.equal(getElementById('stopsResults').children.length,0);
assert.deepEqual(JSON.parse(storage.get('lapan-saved-campsites')),[]);
console.log('PASS: only campsites can be saved and details can be read and removed without GPS or internet');

storage.set('lapan-saved-campsites',JSON.stringify([campsite,all[1]]));
storage.set('lapan-vehicle','car');
getElementById('viewSavedCampsites').onclick();
const clear=getElementById('clearSavedCampsites');
assert.equal(getElementById('savedCampsitesHelp').hidden,false);
assert.equal(clear.hidden,false);
clear.onclick();
assert.equal(JSON.parse(storage.get('lapan-saved-campsites')).length,2);
confirmClear=true;
clear.onclick();
assert.equal(storage.has('lapan-saved-campsites'),false);
assert.equal(storage.get('lapan-vehicle'),'car');
assert.equal(clear.hidden,true);
assert.equal(getElementById('stopsResults').children.length,0);
console.log('PASS: clear all confirms first and removes only saved campsite data while offline');

navigator.onLine=true;
let selected;
let calls=0;
window.LapanPlaces=browser.LapanPlaces;
window.LapanStopsContext.location=async()=>{throw Error('GPS is unavailable')};
window.LapanStopsContext.rvDestinationPicker=()=>({select(item){selected=item;return true}});
offlineApp.fetch=path=>{
 calls++;
 assert.equal(new URL(path,'https://test').searchParams.has('lat'),false);
 return worker.fetch(new Request(new URL(path,'https://test')),{});
};
getElementById('stopsDialog').close=function(){this.open=false};
await getElementById('findRvDestination').onclick();
assert.equal(getElementById('rvCampsiteSearch').hidden,false);
const breakdown=getElementById('rvStayBreakdown');
assert.equal(breakdown.hidden,false);
assert.match(breakdown.textContent,/All 56 stops: 2 day only · 33 overnight only · 2 in both filters · 17 to confirm · 2 public places/);
const nameSearch=getElementById('rvCampsiteName');
const displayedNames=()=>results.children.map(row=>row.children[0].children[0].textContent);
assert.deepEqual(displayedNames(),all.map(item=>item.name));
nameSearch.value='  sElaMa  ';
nameSearch.oninput();
assert.equal(calls,1);
assert.equal(breakdown.hidden,false);
assert.deepEqual(displayedNames(),['Selama Beach Campsite']);
assert.equal(results.children[0].children[0].children[1].textContent,all.find(item=>item.id==='rv/selama-beach').address);
await filterButtons[1].onclick();
assert.deepEqual(displayedNames(),[]);
assert.equal(getElementById('stopsStatus').textContent,'No campsites match this name.');
await filterButtons[2].onclick();
assert.deepEqual(displayedNames(),['Selama Beach Campsite']);
await results.children[0].children[1].children[0].onclick();
assert.equal(selected.id,'rv/selama-beach');
assert.equal(getElementById('stopsDialog').open,false);
assert.equal(breakdown.hidden,true);
await getElementById('findRvDestination').onclick();
assert.equal(nameSearch.value,'');
assert.deepEqual(displayedNames(),overnight.items.map(item=>item.name));
console.log('PASS: campsite name search, all three stay filters, preserved ordering, and destination selection without GPS');

window.LapanStopsContext.location=async()=>({lat:1.48,lon:110.28,label:'Current location'});
offlineApp.fetch=path=>worker.fetch(new Request(new URL(path,'https://test')),{});
await quickRvButton.onclick();
assert.equal(getElementById('rvCampsiteSearch').hidden,true);
assert.deepEqual(displayedNames(),[...kuchingOvernight].sort((a,b)=>a.distance-b.distance).map(item=>item.name));
assert.match(getElementById('stopsStatus').textContent,/closest first/);
await filterButtons[0].onclick();
assert.deepEqual(displayedNames(),[...all].sort((a,b)=>a.distance-b.distance).map(item=>item.name));
await filterButtons[1].onclick();
const kuchingDay=(await (await query(1.48,110.28,'day')).json()).items;
assert.deepEqual(displayedNames(),kuchingDay.sort((a,b)=>a.distance-b.distance).map(item=>item.name));
await filterButtons[0].onclick();
await getElementById('findRvDestination').onclick();
assert.deepEqual(displayedNames(),all.map(item=>item.name));
assert.match(getElementById('stopsStatus').textContent,/by state, then name/);
console.log('PASS: Quick Stops sorts by distance across filters and Find RV campsite keeps directory order with GPS');
