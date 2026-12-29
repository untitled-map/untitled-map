import { tile } from './tile.js'
import words, { language } from './words.js'

const ICONS = { trash: '🗑️', drain: '🍂', glove: '🧤', cart: '🛒' }
const $ = id => document.getElementById(id)
const town = await (await fetch('/map/town.json')).json()
const [west, south, east, north] = town.bounds, bounds = L.latLngBounds([south, west], [north, east])

document.documentElement.lang = language
document.title = words.title
$('here').textContent = words.here

const map = L.map('map', { center: town.center, zoom: town.zoom, minZoom: 11, maxZoom: 19, maxBounds: bounds.pad(.2), zoomControl: false })
L.control.zoom({ position: 'topright', zoomInTitle: words.closer, zoomOutTitle: words.farther }).addTo(map)
map.attributionControl.setPrefix(false)
map.attributionControl.addAttribution('<a href="https://protomaps.com">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>')

const dark = matchMedia('(prefers-color-scheme: dark)')
let ground
const paint = () => {
  ground?.remove()
  ground = protomapsL.leafletLayer({ url: '/map/{z}/{x}/{y}.mvt', maxDataZoom: 15, flavor: dark.matches ? 'dark' : 'light', lang: language, bounds, attribution: '' })
  // Parks, schools and the like get their names where the streets leave room
  ground.labelRules.push({ dataLayer: 'signs', filter: (z, f) => f.props.min_zoom <= z, symbolizer: new protomapsL.CenteredTextSymbolizer({ labelProps: ['name:' + language, 'name'], font: '400 11px sans-serif', lineHeight: 1.3, fill: dark.matches ? '#66755f' : '#5d7355', stroke: dark.matches ? '#1f1f1f' : '#f3f3f0', width: 2 }) })
  ground.addTo(map)
}
dark.addEventListener('change', paint)
paint()

let timer
const note = (text, ms = 4000) => {
  clearTimeout(timer)
  $('note').textContent = text
  if (ms) timer = setTimeout(() => { $('note').textContent = words.hint }, ms)
}
const call = async (path, data) => {
  const r = await fetch('/api/' + path, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  if (!r.ok) throw new Error(r.status === 429 && /json/.test(r.headers.get('Content-Type')) ? 'busy' : 'failed') // Cloudflare itself also sends 429, when the day's share is used up
  return r.json()
}
const sorry = e => note(words[e.message] || words.failed)

// The cells on the screen (tiles of zoom level 14), or null when there are too many
const area = () => {
  const b = map.getBounds(), [x0, y0] = tile(14, b.getNorth(), b.getWest()).map(Math.floor), [x1, y1] = tile(14, b.getSouth(), b.getEast()).map(Math.floor)
  return (x1 - x0 + 1) * (y1 - y0 + 1) > 400 ? null : [x0, y0, x1, y1]
}

const shown = new Map()
// Taken care of, by me or by someone else: the mark fades, and the place is bright for a moment
const brighten = (id, marker) => {
  shown.delete(id)
  marker.closePopup()
  marker.getElement()?.classList.add('gone')
  setTimeout(() => marker.remove(), 3000)
}
let turn = 0, tooFar = false
const load = async () => {
  const mine = ++turn, a = area()
  if (!a) {
    shown.forEach(m => m.remove())
    shown.clear()
    tooFar = true
    return note(words.near, 0)
  }
  if (tooFar) note(words.hint, 0)
  tooFar = false
  let r
  try { r = await call('marks?area=' + a) } catch (e) { return sorry(e) }
  if (mine !== turn) return // the map has moved while waiting
  $('gone').textContent = words.gone(r.gone)
  const ids = new Set(r.marks.map(m => m.id))
  shown.forEach((marker, id) => {
    if (ids.has(id)) return
    const { lat, lng } = marker.getLatLng(), [x, y] = tile(14, lat, lng), asked = x >= a[0] && x < a[2] + 1 && y >= a[1] && y < a[3] + 1
    if (asked && marker.options.expires > Date.now() / 1000) return brighten(id, marker)
    marker.remove()
    shown.delete(id)
  })
  for (const m of r.marks) if (ICONS[m.kind] && !shown.has(m.id)) shown.set(m.id, draw(m))
}

const make = (tag, text, cls = '') => {
  const e = document.createElement(tag)
  e.textContent = text
  e.className = cls
  return e
}
const button = (text, cls, run) => {
  const b = make('button', text, cls)
  b.type = 'button'
  b.onclick = async () => {
    b.disabled = true
    try { await run() } catch (e) { sorry(e) }
    b.disabled = false
  }
  return b
}
const sheet = (...parts) => {
  const d = make('div', '')
  d.append(...parts)
  return d
}

const BUBBLE = { minWidth: 200, maxWidth: 240, autoPanPaddingTopLeft: [5, 56] } // not under the hint

const draw = m => {
  const [label, care] = words.kinds[m.kind]
  const marker = L.marker([m.lat, m.lon], { expires: m.expires, title: label, alt: label, icon: L.divIcon({ className: 'mark', html: `<span>${ICONS[m.kind]}</span>`, iconSize: [36, 36], popupAnchor: [0, -10] }) }).addTo(map)
  marker.bindPopup(() => sheet(
    make('strong', label),
    make('p', [care, words.fades(Math.max(1, Math.ceil((m.expires - Date.now() / 1000) / 86400)))].filter(Boolean).join(' ')),
    button(words.done, 'done', async () => {
      await call('settle', { id: m.id })
      brighten(m.id, marker)
      load()
    })
  ), BUBBLE)
  return marker
}

// A tap that only closes an open bubble must not open a new one
let closed = 0
map.on('popupclose', () => { closed = Date.now() })
map.on('click', e => {
  if (Date.now() - closed < 80) return
  if (map.getZoom() < 16) return map.setView(e.latlng, 17) // come closer first, so that the mark lands where it is meant
  const { lat, lng: lon } = e.latlng.wrap(), choices = make('div', '', 'choices')
  for (const [kind, icon] of Object.entries(ICONS)) {
    const b = button(words.kinds[kind][0], '', async () => {
      const { result } = await call('marks', { kind, lat, lon })
      map.closePopup()
      note(words[result])
      load()
    })
    const i = make('span', icon, 'icon')
    i.ariaHidden = 'true'
    b.prepend(i)
    choices.append(b)
  }
  L.popup(BUBBLE).setLatLng(e.latlng).setContent(sheet(make('strong', words.leave), make('p', words.unsigned), choices)).openOn(map)
})

// With the keyboard, the arrows move the map, and Enter is a tap in the middle of it
map.getContainer().addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === map.getContainer()) map.fire('click', { latlng: map.getCenter() }) })

const about = $('about')
about.append(make('h1', words.title), ...words.about.map(text => make('p', text)))
if (/^(https:|mailto:)/.test(town.contact)) {
  const a = make('a', words.contact)
  a.href = town.contact
  about.append(a)
}
about.append(button(words.close, 'done', () => about.close()))
$('ask').ariaLabel = $('ask').title = words.ask
$('ask').onclick = () => about.showModal()
// Two things are remembered, and only by the browser. Some people switch its storage off
const recall = key => { try { return localStorage[key] } catch {} }
const remember = key => { try { localStorage[key] = 1 } catch {} }
const forget = key => { try { localStorage.removeItem(key) } catch {} }

// It opens by itself until it has been closed once
about.onclose = () => remember('seen')
if (!recall('seen')) about.showModal()

// The location stays in the browser. It moves the map once, and draws a dot that follows while the page is open
const haze = L.circle(town.center, { className: 'haze', interactive: false }), dot = L.circleMarker(town.center, { className: 'dot', radius: 7, interactive: false })
let asked = false, opening = false
const locate = () => {
  map.stopLocate()
  map.locate({ watch: true, enableHighAccuracy: true, timeout: 10000 })
}
$('here').onclick = () => {
  asked = true
  locate()
}
map.on('movestart popupopen', () => { opening = false }) // someone is looking around already, so the map stays with them
map.on('locationfound', ({ latlng, accuracy }) => {
  const inside = bounds.contains(latlng)
  if (inside) {
    haze.setLatLng(latlng).setRadius(accuracy).addTo(map)
    dot.setLatLng(latlng).addTo(map)
  } else {
    haze.remove()
    dot.remove()
  }
  if (asked) remember('here')
  if (inside && (asked || opening)) map.setView(latlng, Math.max(17, map.getZoom()))
  else if (asked) note(words.outside)
  asked = opening = false
})
map.on('locationerror', ({ code }) => {
  if (asked) note(words.lost)
  if (code === 1) forget('here') // not allowed any more
  asked = opening = false
})
// Once the button has found someone, the map opens where they are. Before that, nobody is asked for a location
if (recall('here')) {
  opening = true
  locate()
}

map.on('moveend', load)
setInterval(() => { if (!document.hidden) load() }, 60000)
note(words.hint, 0)
load()
