// Works out where marks may go: along streets and paths, and in parks and the like. Never on a building, a railway or a motorway.
// The result is one table of SIZE × SIZE bits for each tile of zoom level 15, a few meters to a bit. The worker reads it.
import { tile } from '../public/tile.js'

const SIZE = 256
const OPEN = ['park', 'playground', 'pitch', 'recreation_ground', 'village_green', 'dog_park', 'beach', 'sand', 'pedestrian', 'pier']
const CLOSED = ['kindergarten', 'childcare', 'military', 'airfield']
const REACH = { major_road: 16, minor_road: 10, path: 8, other: 10 } // meters from the middle of the street
const KEEP_OFF = { rail: 5, highway: 8 } // the same for tracks and motorways, where nobody should walk
const HARMLESS = ['tram', 'disused', 'abandoned', 'dismantled']
const SPOT = 25 // meters around a kindergarten that the map shows only as a point
const NOT_FOR_ALL = ['private', 'no', 'permit', 'delivery', 'emergency']
const NOT_A_STREET = ['corridor', 'driveway', 'platform', 'busway', 'services']

export const places = (vector, x, y, { schools = false, closed = [] }) => {
  const on = new Uint8Array(SIZE * SIZE)
  const meters = 40075016.7 / 2 ** 15 / Math.cosh(Math.PI * (1 - 2 * (y + .5) / 2 ** 15)) / SIZE // one bit, on the ground
  const each = (layer, type, run) => {
    const l = vector.layers[layer]
    for (let i = 0; i < (l?.length || 0); i++) {
      const f = l.feature(i)
      if (f.type === type) run(f.properties, () => f.loadGeometry().map(part => part.map(p => [p.x * SIZE / f.extent, p.y * SIZE / f.extent])))
    }
  }
  const line = (points, r, value) => {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i], dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy || 1
      for (let v = Math.max(0, Math.floor(Math.min(ay, by) - r)); v <= Math.min(SIZE - 1, Math.max(ay, by) + r); v++) {
        for (let u = Math.max(0, Math.floor(Math.min(ax, bx) - r)); u <= Math.min(SIZE - 1, Math.max(ax, bx) + r); u++) {
          const t = Math.max(0, Math.min(1, ((u + .5 - ax) * dx + (v + .5 - ay) * dy) / d2))
          if (Math.hypot(ax + t * dx - u - .5, ay + t * dy - v - .5) <= r) on[v * SIZE + u] = value
        }
      }
    }
  }
  const area = (rings, value) => {
    for (let v = 0; v < SIZE; v++) {
      const cuts = []
      for (const ring of rings) for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1], [bx, by] = ring[i]
        if (ay <= v + .5 !== by <= v + .5) cuts.push(ax + (v + .5 - ay) / (by - ay) * (bx - ax))
      }
      cuts.sort((a, b) => a - b)
      for (let i = 0; i < cuts.length; i += 2) for (let u = Math.max(0, Math.ceil(cuts[i] - .5)); u < Math.min(SIZE, cuts[i + 1] - .5); u++) on[v * SIZE + u] = value
    }
  }
  const [yes, no] = schools ? [[...OPEN, 'school'], CLOSED] : [OPEN, [...CLOSED, 'school']]
  each('roads', 2, (p, shape) => {
    if (REACH[p.kind] && !p.is_tunnel && !NOT_FOR_ALL.includes(p.access) && !NOT_A_STREET.includes(p.kind_detail) && !NOT_A_STREET.includes(p.service)) for (const l of shape()) line(l, REACH[p.kind] / meters, 1)
  })
  each('landuse', 3, (p, shape) => { if (yes.includes(p.kind)) area(shape(), 1) })
  each('landuse', 3, (p, shape) => { if (no.includes(p.kind)) area(shape(), 0) })
  each('pois', 1, (p, shape) => { if (no.includes(p.kind)) for (const [spot] of shape()) line([spot, spot], SPOT / meters, 0) })
  each('buildings', 3, (p, shape) => area(shape(), 0))
  each('roads', 2, (p, shape) => { if (KEEP_OFF[p.kind] && !p.is_bridge && !p.is_tunnel && !HARMLESS.includes(p.kind_detail)) for (const l of shape()) line(l, KEEP_OFF[p.kind] / meters, 0) })
  for (const [lat, lon, r] of closed) {
    const [cx, cy] = tile(15, lat, lon), spot = [(cx - x) * SIZE, (cy - y) * SIZE]
    line([spot, spot], r / meters, 0)
  }
  const bits = new Uint8Array(SIZE * SIZE / 8)
  on.forEach((v, i) => { if (v) bits[i >> 3] |= 1 << (i & 7) })
  return bits
}
