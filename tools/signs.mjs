// Picks the few names that help people find their way: parks, schools, stations and the like, but no shops.
// Writes them into a tile, as one more layer.
const SIGNS = ['beach', 'cemetery', 'college', 'community_centre', 'hospital', 'library', 'mall', 'marketplace', 'museum', 'park', 'place_of_worship', 'school', 'stadium', 'station', 'theatre', 'townhall', 'university']

const number = (list, item) => list.includes(item) ? list.indexOf(item) : list.push(item) - 1
const zigzag = n => n << 1 ^ n >> 31

export const signs = (vector, tile) => {
  const from = vector.layers.pois, seen = new Set(), keys = [], values = [], found = []
  for (let i = 0; i < (from?.length || 0); i++) {
    const f = from.feature(i), { name, kind } = f.properties
    if (f.type !== 1 || !name || seen.has(name) || !SIGNS.includes(kind)) continue
    seen.add(name)
    const [[{ x, y }]] = f.loadGeometry(), tags = Object.entries(f.properties).filter(([key]) => /^(name(:.+)?|min_zoom)$/.test(key))
    found.push([tags.flatMap(([key, value]) => [number(keys, key), number(values, value)]), [9, zigzag(x), zigzag(y)]])
  }
  if (found.length) tile.writeMessage(3, (_, layer) => {
    layer.writeVarintField(15, 2)
    layer.writeStringField(1, 'signs')
    for (const [tags, point] of found) layer.writeMessage(2, (_, feature) => {
      feature.writePackedVarint(2, tags)
      feature.writeVarintField(3, 1)
      feature.writePackedVarint(4, point)
    })
    for (const key of keys) layer.writeStringField(3, key)
    for (const value of values) layer.writeMessage(4, (_, v) => typeof value === 'string' ? v.writeStringField(1, value) : v.writeVarintField(5, value))
    layer.writeVarintField(5, from.feature(0).extent)
  })
}
