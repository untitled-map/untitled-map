// npm test: runs the worker against a local, temporary database
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader, PbfWriter } from 'pbf'
import { getPlatformProxy } from 'wrangler'
import { tile } from '../public/tile.js'
import { all } from '../public/words.js'
import worker from '../src/worker.js'
import { places } from '../tools/places.mjs'
import { signs } from '../tools/signs.mjs'

const proxy = await getPlatformProxy({ persist: false })
const LAT = 46.05, LON = 14.505, SITE = 'https://map.example'
const back = (z, x, y) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI, x / 2 ** z * 360 - 180] // the reverse of tile()
const [CX, CY] = tile(14, LAT, LON).map(Math.floor), area = [CX - 1, CY - 1, CX + 1, CY + 1]

// The table of places. At first, marks may go anywhere around LAT, LON and nowhere else
let table = (x, y) => Math.abs(x / 2 - CX) < 2 && Math.abs(y / 2 - CY) < 2 ? new Uint8Array(8192).fill(255) : null
const env = { ...proxy.env, ASSETS: { fetch: async url => {
  const bits = table(...url.match(/\/map\/ok\/(\d+)\/(\d+)\.bin$/).slice(1).map(Number))
  return bits ? new Response(bits) : new Response('', { status: 404 })
} } }
for (const sql of (await readFile(new URL('../migrations/0001_marks.sql', import.meta.url), 'utf8')).split(';')) if (sql.trim()) await env.DB.prepare(sql).run()

let clock = Date.parse('2026-05-01T09:30:00Z'), caller = 0
Date.now = () => clock
const hours = n => { clock += n * 3600e3 }
const raw = (path, init) => worker.fetch(new Request(SITE + path, init), env)
const post = (path, data, headers = {}) => raw(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SITE, 'CF-Connecting-IP': 'caller-' + ++caller, ...headers }, body: typeof data === 'string' ? data : JSON.stringify(data) })
const place = async (kind, lat = LAT, lon = LON) => (await (await post('/api/marks', { kind, lat, lon })).json()).result
const see = async () => (await raw('/api/marks?area=' + area)).json()
const rows = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM marks').first()).n

const tests = {
  'places a mark, but not twice in the same spot': async () => {
    assert.equal(await place('trash'), 'placed')
    assert.equal(await place('trash', LAT + .00005, LON + .00005), 'already')
    assert.equal(await place('cart'), 'placed')
    assert.equal(await place('trash', LAT + .0005), 'placed')
    assert.deepEqual((await see()).marks.map(m => m.kind).sort(), ['cart', 'trash', 'trash'])
  },
  'sees a mark on the other side of a cell border': async () => {
    const border = CX / 2 ** 14 * 360 - 180
    assert.equal(await place('glove', LAT, border + .00003), 'placed')
    assert.equal(await place('glove', LAT, border - .00003), 'already')
  },
  'places marks only where they are allowed': async () => assert.equal(await place('trash', LAT + 1), 'off'),
  'removes a mark and keeps only a number': async () => {
    const { id } = (await see()).marks.find(m => m.kind === 'glove')
    for (let i = 0; i < 2; i++) assert.equal((await (await post('/api/settle', { id })).json()).result, 'gone')
    const after = await see()
    assert.equal(after.marks.length, 3)
    assert.equal(after.gone, 1)
  },
  'lets marks fade, and the number with them': async () => {
    hours(25)
    const after = await see()
    assert.deepEqual(after.marks.map(m => m.kind), ['trash', 'trash'])
    assert.equal(after.gone, 0)
    assert.equal(await rows(), 3)
    await worker.scheduled({}, env)
    assert.equal(await rows(), 2)
    hours(6 * 24)
    assert.equal((await see()).marks.length, 0)
  },
  'stops when a place is crowded': async () => {
    for (let i = 0; i < 60; i++) assert.equal(await place('trash', LAT + i * .0002 % .004, LON + Math.floor(i / 20) * .0004), 'placed')
    assert.equal(await place('cart'), 'crowded')
  },
  'does not tell when, or in which order, marks were placed': async () => {
    const { marks } = await see(), ids = marks.map(m => m.id), days = marks.map(m => (m.expires - clock / 1000) / 86400)
    assert.equal(marks.length, 60)
    assert.deepEqual(ids, ids.toSorted()) // the order of random numbers
    assert.ok(days.every(d => d > 6.4 && d <= 7) && new Set(days).size > 1)
    assert.ok(marks.every(m => m.expires % 3600 === 0))
  },
  'keeps its limits when many ask at once': async () => {
    const many = async (n, where) => {
      const results = await Promise.all(Array.from({ length: n }, (_, i) => place('trash', ...where(i))))
      return Object.fromEntries(Object.entries(Object.groupBy(results, r => r)).map(([r, list]) => [r, list.length]))
    }
    const [lat, lon] = back(14, CX + 1.5, CY + .5) // the middle of an empty cell
    assert.deepEqual(await many(20, () => [lat - .003, lon]), { placed: 1, already: 19 })
    assert.deepEqual(await many(80, i => [lat + i % 10 * .0003, lon + Math.floor(i / 10) * .0005]), { placed: 59, crowded: 21 })
  },
  'refuses anything else': async () => {
    const good = { kind: 'trash', lat: LAT, lon: LON }
    const status = async (want, ...a) => assert.equal((await post(...a)).status, want, JSON.stringify(a).slice(0, 90))
    for (const bad of [{ ...good, kind: 'x' }, { ...good, kind: '__proto__' }, { ...good, kind: ['trash'] }, { ...good, lat: '46' }, { ...good, lat: null }, { ...good, lat: 91 }, { ...good, lon: 180 }, {}, [], 'null', '1', '{', '', JSON.stringify({ ...good, note: 'a'.repeat(600) })]) await status(400, '/api/marks', bad)
    await status(400, '/api/settle', { id: 1 })
    await status(400, '/api/marks', good, { 'Content-Type': 'text/plain' })
    await status(403, '/api/marks', good, { Origin: 'https://elsewhere.example' })
    await status(403, '/api/marks', good, { Origin: 'null' })
    await status(404, '/api/other', good)
    for (const a of ['', '1,2,3', '1,2,3,x', '5,5,4,4', '0,0,20,20', '1.5,1,2,2', '1,1,2,2,3', '1,,2,2']) assert.equal((await raw('/api/marks?area=' + a)).status, 400, a)
    for (const method of ['PUT', 'DELETE']) assert.equal((await raw('/api/marks', { method })).status, 404)
  },
  'slows down someone who does a lot at once': async () => {
    const codes = []
    for (let i = 0; i < 25; i++) codes.push((await post('/api/settle', { id: 'none' }, { 'CF-Connecting-IP': 'busy' })).status)
    assert.deepEqual([...new Set(codes)], [200, 429])
    assert.equal(codes.filter(c => c === 200).length, 20)
    const from = async ip => (await post('/api/settle', { id: 'none' }, { 'CF-Connecting-IP': ip })).status
    for (let i = 0; i < 20; i++) await from('2001:db8::' + i)
    assert.equal(await from('2001:db8:0:1f:9:9:9:9'), 429) // the same network
    assert.equal(await from('2001:db8:0:100::1'), 200)
    const looks = await Promise.all(Array.from({ length: 125 }, () => raw('/api/marks?area=' + area, { headers: { 'CF-Connecting-IP': 'curious' } })))
    assert.equal(looks.filter(r => r.status === 200).length, 120)
  },
  'knows streets and parks from houses, tracks and private ground': async () => {
    const [X, Y] = tile(15, LAT + 1, LON).map(Math.floor)
    const shape = (type, kind, points, more) => ({ type, extent: 4096, properties: { kind, ...more }, loadGeometry: () => [points.map(([x, y]) => ({ x, y }))] })
    const street = (kind, y, more) => shape(2, kind, [[0, y], [4096, y]], more), box = (kind, a, b, c, d) => shape(3, kind, [[a, b], [c, b], [c, d], [a, d], [a, b]])
    const layer = (...features) => ({ length: features.length, feature: i => features[i] })
    const vector = { layers: {
      roads: layer(street('minor_road', 1000), street('rail', 1040), street('minor_road', 2000, { access: 'private' }), street('minor_road', 2200, { is_tunnel: true }), street('highway', 2400), street('path', 2430)),
      pois: layer(shape(1, 'kindergarten', [[1800, 3600]])),
      buildings: layer(box('building', 1000, 980, 1100, 1020)),
      landuse: layer(box('park', 0, 3000, 2000, 3800), box('school', 2200, 3000, 4000, 3800))
    } }
    const at = (x, y) => back(15, X + x / 4096, Y + y / 4096)
    const usual = table, use = town => { table = (x, y) => x === X && y === Y ? places(vector, x, y, town) : null }
    use({ closed: [[...at(3000, 1000), 30]] })
    for (const [x, y, want] of [[500, 1000, 'placed'], [500, 1290, 'off'], [1050, 1000, 'off'], [500, 1040, 'off'], [500, 2000, 'off'], [500, 2200, 'off'], [500, 2400, 'off'], [500, 2460, 'placed'], [1000, 3400, 'placed'], [1800, 3600, 'off'], [3000, 3400, 'off'], [3000, 1000, 'off'], [3400, 1000, 'placed']]) {
      assert.equal(await place('trash', ...at(x, y)), want, `${x}, ${y}`)
    }
    use({ schools: true })
    assert.equal(await place('trash', ...at(3000, 3400)), 'placed')
    assert.equal(await place('trash', ...at(3000, 1000)), 'placed')
    table = usual
  },
  'names parks and schools, once each, but no shops': async () => {
    const poi = (kind, name, x, y, more) => ({ type: 1, extent: 4096, properties: { kind, name, min_zoom: 14, ...more }, loadGeometry: () => [[{ x, y }]] })
    const all = [poi('park', 'Tivoli', 100, 200, { 'name:ja': 'チボリ', website: 'x' }), poi('cafe', 'Coffee', 1, 1), poi('park', undefined, 2, 2), poi('school', 'Šola', -30, 4100), poi('park', 'Tivoli', 900, 900)]
    const write = pois => { const to = new PbfWriter(); signs({ layers: pois ? { pois: { length: pois.length, feature: i => pois[i] } } : {} }, to); return new VectorTile(new PbfReader(to.finish())).layers.signs }
    const l = write(all), read = Array.from({ length: l.length }, (_, i) => l.feature(i)).map(f => [f.type, { ...f.properties }, ...f.loadGeometry().flat().map(({ x, y }) => [x, y])])
    assert.equal(l.extent, 4096)
    assert.deepEqual(read, [[1, { name: 'Tivoli', min_zoom: 14, 'name:ja': 'チボリ' }, [100, 200]], [1, { name: 'Šola', min_zoom: 14 }, [-30, 4100]]])
    for (const none of [undefined, [], [all[1]]]) assert.equal(write(none), undefined)
  },
  'says everything in every language': async () => {
    const keys = o => Object.entries(o).map(([k, v]) => typeof v === 'object' ? k + '(' + keys(v) + ')' : k + ':' + typeof v).join()
    for (const words of Object.values(all)) assert.equal(keys(words), keys(all.en))
  },
  'has no place for a name': async () => {
    const columns = async t => (await env.DB.prepare(`SELECT name FROM pragma_table_info('${t}')`).all()).results.map(c => c.name).join()
    assert.equal(await columns('marks'), 'id,kind,lat,lon,cx,cy,expires')
    assert.equal(await columns('gone'), 'hour,n')
  }
}
let failed = 0
for (const [name, run] of Object.entries(tests)) try { await run(); console.log('ok    ' + name) } catch (e) { failed++; console.log('FAIL  ' + name + '\n' + e.message) }
await proxy.dispose()
console.log(failed ? `${failed} failed` : 'All passed')
process.exit(failed ? 1 : 0)
