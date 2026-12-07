// Live Earth data: earthquakes (USGS), natural events (NASA EONET), the satellite picture (NASA GIBS),
// places (OpenStreetMap) and world news (GDELT). A local stub stands in for the agencies; the tools must
// pass on exactly what the source said, with its link and date, and say plainly when it said nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let server;
let earth;
let router;
let up = true;

const routes = {
  // Open-Meteo knows towns only; regions and unknown names give nothing (as the real service does)
  '/v1/search': (u) => ['Nowhereville', 'Sundarbans'].includes(u.searchParams.get('name')) ? { results: [] } : { results: [{ name: 'Rajkot', latitude: 22.3, longitude: 70.8, country: 'India', admin1: 'Gujarat' }] },
  '/fdsnws/event/1/query': () => ({ features: [{ properties: { mag: 4.1, place: '20 km N of Bhachau, India', time: Date.parse('2026-12-06T10:00:00Z'), url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000test', tsunami: 0 }, geometry: { coordinates: [70.3, 23.4, 10] } }] }),
  '/api/v3/events': () => ({ events: [
    { title: 'Wildfire near Junagadh', link: 'https://eonet.gsfc.nasa.gov/api/v3/events/EONET_1', categories: [{ title: 'Wildfires' }], sources: [{ url: 'https://inciweb.example/1' }], geometry: [{ date: '2026-12-05T00:00:00Z', coordinates: [70.4, 21.5] }] },
    { title: 'Wildfire in Chile', link: 'https://eonet.gsfc.nasa.gov/api/v3/events/EONET_2', categories: [{ title: 'Wildfires' }], sources: [], geometry: [{ date: '2026-12-05T00:00:00Z', coordinates: [-71, -33] }] },
  ] }),
  // OpenStreetMap: a region it knows, a village under its short name, nothing for unknown names
  '/search': (u) => /Nowhere|^Tower$|Rann Utsav|^Utsav/.test(u.searchParams.get('q')) ? []
    : u.searchParams.get('q') === 'Sundarbans' ? [{ name: 'Sundarbans', display_name: 'Sundarbans, West Bengal, India', lat: '21.94', lon: '88.89', address: { country: 'India', state: 'West Bengal' } }]
    : u.searchParams.get('q') === 'Dhordo' ? [{ display_name: 'Dhordo, Kachchh, Gujarat, India', osm_type: 'node', osm_id: 7, category: 'place', type: 'village', lat: '23.82', lon: '69.67', extratags: {} }]
    : [{ display_name: 'Rajkot, Gujarat, India', osm_type: 'relation', osm_id: 1, category: 'boundary', type: 'administrative', lat: '22.30', lon: '70.80', extratags: {} }],
  '/api/v2/doc/doc': () => ({ articles: [{ title: 'Port strike ends', url: 'https://news.example.com/a', domain: 'news.example.com', seendate: '20261206T101500Z', language: 'English', sourcecountry: 'India' }] }),
};

test.before(async () => {
  server = http.createServer((req, res) => {
    if (!up) { res.writeHead(503); return res.end(); }
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/v1/snapshot') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(Buffer.from([0xff, 0xd8, 0xff])); }
    const h = routes[u.pathname];
    if (!h) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(h(u)));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, { GEOCODE_BASE_URL: b, USGS_BASE_URL: b, EONET_BASE_URL: b, GIBS_SNAPSHOT_URL: b, NOMINATIM_BASE_URL: b, GDELT_BASE_URL: b, GIBS_MIN_BYTES: '1' });
  earth = require('../dist/shared/services/chat/earth.js');
  router = require('../dist/shared/services/chat/router.js');
});
test.after(() => server?.close());

test('earthquakes come from USGS with magnitude, place, time, link and distance', async () => {
  const r = await earth.disasterTool('Gujarat mein bhukamp aaya kya?', 'Rajkot');
  assert.equal(r.ok, true);
  const q = r.items.find(i => i.source === 'USGS');
  assert.match(q.title, /M4\.1 earthquake — 20 km N of Bhachau/);
  assert.equal(q.url, 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000test');
  assert.equal(q.date, '2026-12-06T10:00:00.000Z');
  assert.match(q.text, /km from Rajkot/);
});

test('natural events come from NASA EONET, only those near the place', async () => {
  const r = await earth.disasterTool('any forest fire near here?', 'Rajkot');
  assert.equal(r.ok, true);
  assert.deepEqual(r.items.map(i => i.title), ['Wildfire near Junagadh (Wildfires)']);
});

test('the satellite picture is a real NASA image link with a Worldview link', async () => {
  const r = await earth.satelliteTool('Rajkot', '2026-12-05');
  assert.equal(r.ok, true);
  assert.match(r.items[0].url, /\/api\/v1\/snapshot\?REQUEST=GetSnapshot&TIME=2026-12-05&BBOX=21\.3,69\.8,23\.3,71\.8/);
  assert.match(r.items[1].url, /^https:\/\/worldview\.earthdata\.nasa\.gov\//);
  process.env.GIBS_MIN_BYTES = '100';
  const black = await earth.satelliteTool('Rajkot', '2026-12-04');
  process.env.GIBS_MIN_BYTES = '1';
  assert.equal(black.ok, false, 'a near-empty picture is not shown as a satellite picture');
  const none = await earth.satelliteTool('Nowhereville');
  assert.equal(none.ok, false);
  assert.match(none.note, /not found/);
});

test('places come from OpenStreetMap; an unknown place is said plainly', async () => {
  const r = await earth.mapTool('Rajkot');
  assert.equal(r.ok, true);
  assert.equal(r.items[0].url, 'https://www.openstreetmap.org/relation/1');
  const none = await earth.mapTool('Nowhere Tower');
  assert.equal(none.items.length, 0);
  assert.match(none.note, /not on OpenStreetMap/);
  // a long name not on the map is searched again by its last words, and says so
  const short = await earth.mapTool('Rann Utsav Dhordo');
  assert.equal(short.items[0].url, 'https://www.openstreetmap.org/node/7');
  assert.match(short.items[0].title, /found as "Dhordo"/);
});

test('a region the town list does not know (Sundarbans) is found on OpenStreetMap', async () => {
  const g = await earth.geocode('Sundarbans');
  assert.deepEqual([g.name, g.lat, g.lon, g.admin], ['Sundarbans', 21.94, 88.89, 'West Bengal']);
  assert.equal(await earth.geocode('Nowhereville'), null);
});

test('sentence words are not places; a place the model names must be in the question', async () => {
  assert.equal(router.rulePlan('Are there any active severe storms or cyclones right now?', 'builder').place, '');
  const mine = router.rulePlan('Mere ghar ke bahar abhi kitni gaadiyan khadi hain? satellite se dekh ke batao', 'builder');
  assert.equal(mine.place, '');
  assert.deepEqual(mine.tools, []);
  assert.equal(mine.ask_back, '', 'no address is asked: no satellite picture here can show cars');
  assert.equal(router.rulePlan('Rajkot ka satellite photo dikhao', 'builder').place, 'Rajkot');
  assert.equal(router.rulePlan('Show me a satellite image of Mumbai', 'builder').place, 'Mumbai');
  const p = router.planFromRouterAnswer({ mode: 'general', tools: ['disaster'], place: 'Arequipa' }, 'Are there any active severe storms or cyclones right now?', 'builder');
  assert.equal(p.place, '');
  const japan = router.planFromRouterAnswer({ mode: 'news', tools: ['news', 'web'] }, 'Japan mein recent earthquake kitne magnitude ka tha?', 'builder');
  assert.ok(japan.tools.includes('disaster'), 'an earthquake question always reads USGS');
  assert.equal(japan.place, 'Japan');
});

test('GDELT world news keeps the article link and date', async () => {
  const r = await earth.gdeltTool('port strike');
  assert.equal(r.ok, true);
  assert.equal(r.items[0].url, 'https://news.example.com/a');
  assert.equal(r.items[0].date, '2026-12-06T10:15:00Z');
});

test('when the agencies do not answer, nothing is made up', async () => {
  up = false;
  try {
    const d = await earth.disasterTool('earthquake today', 'Surat');
    assert.equal(d.ok, false);
    assert.equal(d.items.length, 0);
    const s = await earth.satelliteTool('Surat');
    assert.equal(s.ok, false);
    const g = await earth.gdeltTool('something new');
    assert.equal(g.ok, false);
  } finally { up = true; }
});

test('the rule router sends disaster, satellite and place questions to these tools', () => {
  assert.deepEqual(router.rulePlan('Any earthquake in Gujarat today?', 'builder').tools, ['disaster']);
  const s = router.rulePlan('Show me a satellite image of Mumbai', 'builder');
  assert.deepEqual(s.tools, ['satellite']);
  assert.equal(s.place, 'Mumbai');
  assert.deepEqual(router.rulePlan('Statue of Unity kahan hai?', 'builder').tools, ['map']);
});
