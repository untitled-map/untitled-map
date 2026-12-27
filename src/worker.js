// The whole server. It keeps where a mark is, what kind it is and when it fades. It never keeps who placed or removed it.
import { tile } from '../public/tile.js'

// Kinds of marks, and the days until a mark fades by itself
const DAYS = { trash: 7, drain: 3, glove: 30, cart: 1 }
const HOUR = 3600, DAY = 24 * HOUR
const CLOSE = 0.000135 // degrees of latitude, about 15 m
const CROWDED = 60 // marks in one cell
const MAX_CELLS = 400, MAX_COLUMNS = 90, MAX_BODY = 500 // D1 takes 100 values in one query

const now = () => Math.floor(Date.now() / 1000)
const answer = (status, data = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })

// Pages ask for marks by cell: a tile of zoom level 14, one to two kilometers wide
const cell = (lat, lon) => tile(14, lat, lon).map(Math.floor)

// Streets, paths and parks only. The table comes from tools/places.mjs
const allowed = async (env, lat, lon) => {
  const [x, y] = tile(15, lat, lon), r = await env.ASSETS.fetch(`https://assets/map/ok/${Math.floor(x)}/${Math.floor(y)}.bin`)
  if (!r.ok) return false
  const bits = new Uint8Array(await r.arrayBuffer()), i = Math.floor(y % 1 * 256) * 256 + Math.floor(x % 1 * 256)
  return bits.length === 8192 && (bits[i >> 3] >> (i & 7) & 1) === 1
}

const list = async (env, area) => {
  const [x0, y0, x1, y1] = area
  if (area.length !== 4 || !area.every(Number.isInteger) || x1 < x0 || y1 < y0 || x1 - x0 >= MAX_COLUMNS || (x1 - x0 + 1) * (y1 - y0 + 1) > MAX_CELLS) return answer(400)
  const columns = Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i)
  const [marks, gone] = await env.DB.batch([
    env.DB.prepare(`SELECT id, kind, lat, lon, expires FROM marks WHERE cx IN (${columns.map(() => '?')}) AND cy BETWEEN ? AND ? AND expires > ? LIMIT 3000`).bind(...columns, y0, y1, now()),
    env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM gone WHERE hour > ?').bind(Math.floor((now() - DAY) / HOUR))
  ])
  return answer(200, { marks: marks.results, gone: gone.results[0].n })
}

const place = async (env, { kind, lat, lon }) => {
  if (typeof kind !== 'string' || !Object.hasOwn(DAYS, kind) || typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 85) || !(Math.abs(lon) < 180)) return answer(400)
  lat = Number(lat.toFixed(5))
  lon = Number(lon.toFixed(5))
  if (!await allowed(env, lat, lon)) return answer(200, { result: 'off' })
  // Up to half a day less, at random, so that the time of fading does not tell the time of placing
  const expires = Math.floor((now() + (DAYS[kind] - Math.random() / 2) * DAY) / HOUR) * HOUR
  const dy = CLOSE, dx = dy / Math.cos(lat * Math.PI / 180), [cx, cy] = cell(lat, lon), [x0, y0] = cell(lat + dy, lon - dx), [x1, y1] = cell(lat - dy, lon + dx)
  const near = 'SELECT 1 FROM marks WHERE cx IN (?1, ?2) AND cy IN (?3, ?4) AND kind = ?5 AND expires > ?6 AND lat BETWEEN ?7 AND ?8 AND lon BETWEEN ?9 AND ?10'
  const around = [x0, x1, y0, y1, kind, now(), lat - dy, lat + dy, lon - dx, lon + dx]
  // One statement, so that simultaneous requests cannot get past the checks
  const { meta } = await env.DB.prepare(`INSERT INTO marks (id, kind, lat, lon, cx, cy, expires) SELECT ?11, ?5, ?12, ?13, ?14, ?15, ?16
    WHERE NOT EXISTS (${near}) AND (SELECT COUNT(*) FROM marks WHERE cx = ?14 AND cy = ?15 AND expires > ?6) < ?17`).bind(...around, crypto.randomUUID(), lat, lon, cx, cy, expires, CROWDED).run()
  if (meta.changes) return answer(200, { result: 'placed' })
  return answer(200, { result: await env.DB.prepare(near).bind(...around).first() ? 'already' : 'crowded' })
}

const settle = async (env, { id }) => {
  if (typeof id !== 'string') return answer(400)
  const { meta } = await env.DB.prepare('DELETE FROM marks WHERE id = ? AND expires > ?').bind(id, now()).run()
  if (meta.changes) await env.DB.prepare('INSERT INTO gone (hour, n) VALUES (?, 1) ON CONFLICT (hour) DO UPDATE SET n = n + 1').bind(Math.floor(now() / HOUR)).run()
  return answer(200, { result: 'gone' }) // also when someone else was first
}

const body = async req => {
  if (!/^application\/json\b/i.test(req.headers.get('Content-Type') || '') || !req.body) return null
  let text = ''
  for await (const part of req.body.pipeThrough(new TextDecoderStream())) if ((text += part).length > MAX_BODY) return null
  try {
    const data = JSON.parse(text)
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

// One household has one IPv4 address, or one IPv6 network (/56): the first three groups of the address and half of the fourth
const network = ip => {
  if (!ip.includes(':')) return ip
  const groups = ip.replace('::', ':0:0:0:0:').split(':')
  return [...groups.slice(0, 3), groups[3].padStart(4, '0').slice(0, 2)].join(':')
}

const api = async (req, env, url) => {
  const from = { key: network(req.headers.get('CF-Connecting-IP') || 'unknown') }
  if (req.method === 'GET' && url.pathname === '/api/marks') {
    if (!(await env.READS.limit(from)).success) return answer(429)
    return list(env, (url.searchParams.get('area') || '').split(',').map(v => v === '' ? NaN : Number(v)))
  }
  const run = req.method === 'POST' && { '/api/marks': place, '/api/settle': settle }[url.pathname]
  if (!run) return answer(404)
  if (req.headers.get('Origin') !== url.origin) return answer(403)
  if (!(await env.WRITES.limit(from)).success) return answer(429)
  const data = await body(req)
  return data ? run(env, data) : answer(400)
}

export default {
  async fetch(req, env) {
    try {
      return await api(req, env, new URL(req.url))
    } catch (e) {
      console.error(e)
      return answer(500)
    }
  },
  async scheduled(event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM marks WHERE expires <= ?').bind(now()),
      env.DB.prepare('DELETE FROM gone WHERE hour <= ?').bind(Math.floor((now() - DAY) / HOUR))
    ])
  }
}
