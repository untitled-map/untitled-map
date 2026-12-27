// Position on the map in tiles of zoom level z. The page, the server and the tools all use this
export const tile = (z, lat, lon) => [(lon + 180) / 360 * 2 ** z, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z]
