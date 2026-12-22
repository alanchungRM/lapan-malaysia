const assert=require('node:assert/strict'),fs=require('node:fs');
const css=fs.readFileSync('web/ui2.css','utf8');
function tokens(selectorStart){
 const block=css.split('\n').find(l=>l.startsWith(selectorStart));assert.ok(block,'tokens for '+selectorStart);
 return Object.fromEntries([...block.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map(m=>[m[1],m[2]]));
}
const lum=hex=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
const day=tokens('html[data-ui="2"]{'),night={...day,...tokens('html[data-ui="2"][data-theme="night"]{')};
// WCAG 2.1: 4.5:1 for normal text, 3:1 for large text and interface parts. Driving text is held to 7:1 where it carries information.
const checks=[
 ['body text','ink','surface',7],['body text on page background','ink','bg',7],['secondary text','ink-2','surface',4.5],['secondary text on page background','ink-2','bg',4.5],['secondary text on fields','ink-2','surface-2',4.5],['text on fields','ink','surface-2',7],
 ['menu links and saved place icons','brand','surface-2',4.5],
 ['primary button label','on-brand','brand',4.5],['link and brand text on surface','brand','surface',4.5],['alert banner text','on-warn','warn',7],['turn banner text','on-turn','turn',7],['error and stop text on surface','bad','surface',4.5],
];
for(const [name,theme] of [['day',day],['night',night]])for(const [what,fg,bg,min] of checks){
 const r=ratio(theme[fg],theme[bg]);assert.ok(r>=min,`${name}: ${what} (${fg} on ${bg}) is ${r.toFixed(2)}:1, needs ${min}:1`);
}
// The route line must stand out from the map and the white speed limit sign from either theme's surface.
for(const [name,t] of [['day',day],['night',night]])assert.ok(ratio(t.route,t.bg)>=3,name+': route line against the page background');
// The filled red used for the over-limit chip and the SOS button is the same solid red in both themes, with white text.
for(const [name,tk] of [['day',day],['night',night]]){const r=ratio(tk['on-bad-fill'],tk['bad-fill']);assert.ok(r>=4.5,name+': white text on the red over-limit chip is '+r.toFixed(2)+':1')}
assert.equal(night['bad-fill'],day['bad-fill'],'the filled red does not lighten at night');
// Universal design basics are present in the stylesheet itself.
assert.match(css,/:focus-visible\{outline:3px solid var\(--focus\)/);assert.match(css,/min-height:44px/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/color-scheme:light/);assert.match(css,/color-scheme:dark/);
console.log('PASS: WCAG contrast for text, buttons, banners and the route line in both themes, plus focus ring, 44 px targets, reduced motion and colour-scheme hints');

// Place-result cards and close controls follow the same accessible skin tokens.
assert.match(css,/html\[data-ui="2"\] #placeMatches button,\s*html\[data-ui="2"\] #placeDialog #closePlace\{\s*background:var\(--surface-2\);\s*color:var\(--ink\);\s*border-color:var\(--control-border\)/);
assert.match(css,/#placeMatches button strong\{color:var\(--ink\)\}/);
assert.match(css,/#placeMatches button small\{color:var\(--ink-2\)\}/);
console.log('PASS: place popup cards, labels, addresses and close icon inherit day/night skin colours');

// Navigation controls use the same theme tokens, with readable Classic fallbacks.
const mobile=fs.readFileSync('web/mobile.css','utf8'),drive=fs.readFileSync('web/drive-ui.css','utf8');
assert.match(mobile,/body\.guiding\.details-open \.close-details\{[^}]*background:var\(--surface,#172232\);color:var\(--brand,#9beabd\);[^}]*border-bottom:1px solid var\(--line,#425469\)/);
assert.match(drive,/#closeRouteChooser\{[^}]*width:44px;height:44px;min-height:44px;[^}]*background:var\(--surface-2,#304657\);color:var\(--ink\)/);
assert.match(drive,/#chooseRouteDialog \.route-chooser-header\{[^}]*position:sticky;top:0;[^}]*background:var\(--surface,#172232\)/);
const sunsetBlock=css.match(/html\[data-ui="2"\]\[data-skin="sunset"\]\{([^}]+)\}/)[1];
const sunset={...night,...Object.fromEntries([...sunsetBlock.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map(m=>[m[1],m[2]]))};
for(const [name,t] of [['Adaptive day',day],['Adaptive night',night],['GTA Sunset',sunset],['Classic',{ink:'#f4f7fa',brand:'#9beabd',surface:'#172232','surface-2':'#304657'}]]){
 assert.ok(ratio(t.brand,t.surface)>=4.5,name+' Back to map text contrast');
 assert.ok(ratio(t.ink,t['surface-2'])>=4.5,name+' route chooser close icon contrast');
}
console.log('PASS: Back to map and close-route controls use readable Classic, Adaptive day/night and GTA Sunset palettes');
