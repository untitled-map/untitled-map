// Makes everything that depends on the town: the map, the places where marks may go, and copies of the browser libraries.
// Reads town.local.json if there is one, otherwise town.json. Writes public/map and public/vendor.
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader, PbfWriter } from 'pbf'
import { PMTiles } from 'pmtiles'
import { tile } from '../public/tile.js'
import { places } from './places.mjs'
import { signs } from './signs.mjs'

const LOWEST = 8, HIGHEST = 15, MAX_FILES = 19000 // Cloudflare takes 20,000 files on the free plan
const UNUSED = ['pois', 'boundaries'] // layers that the page does not draw
const DRAFT = '.map-draft' // the finished map replaces the old one at the end

const save = async (path, data) => {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, data)
}

const latestBuild = async () => {
  for (let i = 0; i < 10; i++) {
    const url = `https://build.protomaps.com/${new Date(Date.now() - i * 864e5).toISOString().slice(0, 10).replaceAll('-', '')}.pmtiles`
    if ((await fetch(url, { method: 'HEAD' })).ok) return url
  }
  throw new Error('No recent map found at build.protomaps.com')
}

// Copies a tile without the unused layers, and adds the signs. A layer is field 3 of a tile, and its name is field 1 of the layer
const slim = (data, vector) => {
  const from = new PbfReader(data), to = new PbfWriter()
  while (from.pos < from.length) {
    if (from.readVarint() !== (3 << 3 | 2)) throw new Error('Unexpected tile format')
    const layer = from.readBytes(), { name } = new PbfReader(layer).readFields((field, r, p) => { if (field === 1) r.name = p.readString() }, {})
    if (!UNUSED.includes(name)) to.writeBytesField(3, layer)
  }
  signs(vector, to)
  return to.finish()
}

const town = JSON.parse(await readFile(existsSync('town.local.json') ? 'town.local.json' : 'town.json', 'utf8'))
const [west, south, east, north] = town.bounds
if (!(west < east && south < north)) throw new Error('"bounds" must be [west, south, east, north]')
for (const spot of town.closed || []) {
  const [lat, lon, meters] = Array.isArray(spot) ? spot : []
  if (!(south <= lat && lat <= north && west <= lon && lon <= east && meters > 0)) throw new Error('"closed" must list [latitude, longitude, meters] inside "bounds", not ' + JSON.stringify(spot))
}
const tiles = []
for (let z = LOWEST; z <= HIGHEST; z++) {
  const [x0, y0] = tile(z, north, west).map(Math.floor), [x1, y1] = tile(z, south, east).map(Math.floor)
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tiles.push([z, x, y])
}
const files = tiles.length + tiles.filter(([z]) => z === HIGHEST).length
if (files > MAX_FILES) throw new Error(`The area is too large (${files} files, at most ${MAX_FILES}). Make "bounds" smaller`)

const url = await latestBuild(), source = new PMTiles(url)
console.log(`${tiles.length} tiles from ${url}`)
await rm(DRAFT, { recursive: true, force: true })
let bytes = 0, next = 0
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < tiles.length) {
    const [z, x, y] = tiles[next++], found = await source.getZxy(z, x, y)
    if (!found) continue
    const full = new Uint8Array(found.data), vector = new VectorTile(new PbfReader(full)), data = slim(full, vector)
    bytes += data.length
    await save(`${DRAFT}/${z}/${x}/${y}.mvt`, data)
    if (z === HIGHEST) await save(`${DRAFT}/ok/${x}/${y}.bin`, places(vector, x, y, town))
  }
}))
await save(`${DRAFT}/town.json`, JSON.stringify({ bounds: town.bounds, center: town.center, zoom: town.zoom, contact: town.contact || '' }))
await rm('public/map', { recursive: true, force: true })
await rename(DRAFT, 'public/map')
for (const [from, to] of [['leaflet/dist/leaflet.js', 'leaflet.js'], ['leaflet/dist/leaflet.css', 'leaflet.css'], ['leaflet/LICENSE', 'leaflet.LICENSE.txt'], ['protomaps-leaflet/dist/protomaps-leaflet.js', 'protomaps-leaflet.js'], ['protomaps-leaflet/LICENSE', 'protomaps-leaflet.LICENSE.txt']]) {
  await mkdir('public/vendor', { recursive: true })
  await copyFile('node_modules/' + from, 'public/vendor/' + to)
}
console.log(`${(bytes / 1e6).toFixed(1)} MB in public/map`)
