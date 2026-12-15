const assert = require('node:assert/strict');
require('../web/road-restrictions.js');
const { request } = require('../web/routing.js');
const { compact, format, iconName, speech } = require('../web/directions.js');

const coords = offsets => offsets.map(([east, north]) => [101.42 + east / 111320, 2.98 + north / 111320]);
const step = (offsets, type, modifier, name = 'Lebuhraya Pulau Indah', ref = '181') => {
  const coordinates = coords(offsets);
  return {
    name, ref, geometry: { type: 'LineString', coordinates },
    maneuver: { type, modifier, location: coordinates[0] },
  };
};
const approach = step([[0, -150], [0, 0]], 'depart', 'straight');
const reversal = [[0, 0], [5, 6], [24, 6], [32, 1], [32, -120]];
const candidate = { ...step(reversal, 'fork', 'slight right'), instruction: 'Keep right' };
const through = step([[0, 0], [18, 30], [25, 130]], 'fork', 'slight right');
const right = step([[0, 0], [12, 8], [120, 8]], 'turn', 'right');
const distant = step([[0, 0], [4, 40], [30, 60], [65, 40], [65, -120]], 'fork', 'slight right');
const unrelated = step(reversal, 'turn', 'right', 'Jalan Lain', '3218');
const roundabout = step(reversal, 'roundabout', 'right');
const route = next => ({
  geometry: { type: 'LineString', coordinates: [...approach.geometry.coordinates, ...next.geometry.coordinates.slice(1)] },
  legs: [{ steps: [approach, next] }],
});

// Route 181 frontage-lane crossover near Jalan Pandamaran. A wider sweep can
// exceed the generic divided-road tolerance before the direction reverses.
const pulauPoint = [101.41979, 2.98343];
const atPulau = part => {
  const coordinates = part.geometry.coordinates.map(([lon,lat]) =>
    [pulauPoint[0]+lon-101.42,pulauPoint[1]+lat-2.98]);
  return {...part,geometry:{...part.geometry,coordinates},
    maneuver:{...part.maneuver,location:coordinates[0]}};
};
const wide = step([[0,0],[5,6],[50,6],[51,0],[51,-120]],'fork','right');
const pulau = {legs:[{steps:[atPulau(approach),atPulau(wide)]}]};

(async () => {
  const originalFetch = global.fetch;
  try {
    const routes = [...([candidate, through, right, distant, unrelated, roundabout, wide].map(route)),pulau];
    const from = [101.42, 2.978], to = [101.421, 2.977];
    global.fetch = async () => Response.json(structuredClone({ code: 'Ok', routes, source: 'TomTom' }));
    const result = await request(from, to, true, undefined, true, 'rerouting');
    const corrected = result.routes[0].legs[0].steps[1];
    assert.deepEqual(corrected.maneuver, { ...candidate.maneuver, type: 'turn', modifier: 'uturn' });
    assert.deepEqual(result.routes[0].geometry, routes[0].geometry);
    assert.deepEqual(corrected.geometry, candidate.geometry);
    assert.equal(compact(corrected).action, 'U-turn');
    assert.equal(iconName(corrected), 'uturn');
    assert.match(format(corrected), /^Make a U-turn/);
    assert.equal(speech(corrected), 'Make a U-turn, route 181');
    for (let i = 1; i < routes.length - 1; i++) assert.deepEqual(result.routes[i].legs, routes[i].legs);

    const pulauTurn = result.routes.at(-1).legs[0].steps[1];
    assert.equal(iconName(pulauTurn),'uturn');
    assert.deepEqual(compact(pulauTurn),{action:'U-turn',detail:'181 · Lebuhraya Pulau Indah'});
    assert.match(speech(pulauTurn),/^Make a U-turn/);

    const crossover = atPulau(step([[0,0],[4,13],[28,30],[48,28]],'fork','right'));
    const returnLane = atPulau(step([[48,28],[52,20],[52,-100]],'turn','slight left','Pulau Indah Expressway',''));
    const exit = {...returnLane, name:'Jalan Pandamaran', ref:''};
    const forwardLane = atPulau(step([[48,28],[52,50],[52,100]],'turn','slight left'));
    const splitRoutes = [returnLane,exit,forwardLane].map(next=>({
      provider:'Valhalla',legs:[{steps:[atPulau(approach),crossover,next]}],
    }));
    global.fetch = async () => Response.json({code:'Ok',source:'Valhalla',routes:splitRoutes});
    const splitResult = await request(from,to,true,undefined,true,'rerouting');
    const splitSteps = splitResult.routes[0].legs[0].steps;
    assert.equal(compact(splitSteps[1]).action,'U-turn');
    assert.equal(iconName(splitSteps[1]),'uturn');
    assert.match(speech(splitSteps[1]),/^Make a U-turn/);
    assert.deepEqual(splitSteps[1].geometry,crossover.geometry);
    assert.deepEqual(splitSteps[2],returnLane);
    for(const route of splitResult.routes.slice(1)) assert.deepEqual(route.legs[0].steps[1],crossover);

    global.fetch = async url => url === '/api/route'
      ? Response.json({ allowBasic: true }, { status: 503 })
      : Response.json({ code: 'Ok', routes: [routes[0]] });
    const fallback = await request(from, to, true, undefined, true, 'planning', true);
    assert.equal(fallback.routes[0].provider, 'OSRM');
    assert.equal(compact(fallback.routes[0].legs[0].steps[1]).action, 'U-turn');
    console.log('PASS: tight same-road reversal gets U-turn guidance while turns, forks and roundabouts retain theirs');
  } finally {
    global.fetch = originalFetch;
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
