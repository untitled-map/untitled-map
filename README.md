# Untitled map

[日本語](README.ja.md)

A map of small things that someone could take care of: litter, leaves on a drain, a dropped glove, a stray shopping cart.

Someone notices one and leaves a mark. Someone else passes by, takes care of it if they feel like it, and removes the mark. Neither learns who the other was. That is all.

![The map with a few marks on it](docs/map.jpg)

## What it keeps

- For each mark: where it is, which of the four kinds it is, and the hour when it fades by itself. That is up to 1, 3, 7 or 30 days later, depending on the kind, and a little at random, so that it does not tell when the mark was placed
- How many marks were taken care of in the last 24 hours. The server counts by the hour, and the map shows the sum

There are no accounts, names, points, rankings, photos, comments or cookies, and the server does not record who placed or removed a mark. To slow down floods, Cloudflare counts how often one network reads and writes within a minute. The app itself neither stores nor logs the address.

Cloudflare always keeps a history of the database, for 7 days on the free plan and 30 days on the paid one. With it, the person who runs the map could see marks that are gone, and when they came and went.

“Where I am” only moves the map and draws a dot, which follows while the page is open. The position is not sent. But the page loads the part of the map that is on the screen, so the server can tell roughly where someone is looking, to about half a kilometer.

The first time someone opens the map, the “?” window opens by itself. That it has been closed is kept only in their browser, and is not sent.

Once “Where I am” has found someone, the map opens where they are from then on, with the dot. It does not ask for a location before the button is pressed. That the button was used is also kept only in their browser. Where they were is not kept.

## Use it for your town

A mark brings people to a place. Nobody can tell who placed it, so someone could use one to lure a person. Where dark or quiet streets are dangerous, do not run this, or keep the area small.

You need [Node.js](https://nodejs.org) 22.19 or later. To put it online, you also need a [Cloudflare](https://www.cloudflare.com) account; the free plan should be enough to start with.

1. Download this repository and run `npm install` in its folder.
2. Set your town in `town.json`:

   | | |
   |---|---|
   | `bounds` | The area: west, south, east, north, in degrees |
   | `center`, `zoom` | What the map shows first |
   | `schools` | `true` where school grounds are open to everyone on days off. With `false`, marks cannot be placed there |
   | `closed` | Places where marks must not go, each as `[latitude, longitude, meters]`. Not secret: anyone can find out by trying |
   | `contact` | A link for the “?” window, starting with `https:` or `mailto:`. Leave it empty for none |

   If you publish your copy of this code, write them in `town.local.json` instead. Git ignores that file.

3. `npm run map` makes the map. For the town in the example, that takes about ten seconds.
4. `npm run dev` runs it on your computer, at http://localhost:8787.
5. `npx wrangler login` and then `npm run deploy` put it online. When asked whether to go on, answer `y`.

   The address is `https://untitled-map.<name>.workers.dev`. To change the `untitled-map` part, change `name` in `wrangler.jsonc`. Your Cloudflare account has one `<name>`. If it has none yet, you are asked to choose it here. Everyone who opens the map sees it, so if you would rather not say who you are, pick one that does not tell. After you choose a name for the first time, the address takes a few minutes to work.

   The first time, this also makes the database and writes its ID into `wrangler.jsonc`. If you publish your copy of this code, leave that line out: nobody else can use your database.

After a change in `town.json`, or to get newer streets, repeat steps 3 and 5.

The map names streets, and also parks, schools, stations and the like, but no shops. The list is at the top of `tools/signs.mjs`.

Cloudflare's free plan allows 100,000 requests and 5 million database rows read a day. With 300 marks in the town of the example, the rows run out first, after roughly 4,000 visits. When the day's share is used up, the map stops working until midnight UTC, and nothing is charged. One network can read about 120 times and write about 20 times a minute (see `wrangler.jsonc`). That slows down a flood, but it does not stop a determined one.

## Where marks can go

`npm run map` works this out from OpenStreetMap: along streets and paths, and in parks, playgrounds, sports grounds and beaches. Not on buildings, railway tracks, motorways, kindergartens or military ground, as far as OpenStreetMap shows them, and not at schools unless you allow it. Private roads are left out too, except right next to a public one.

It is not perfect. When a mark bothers someone, anyone can remove it. If it keeps coming back, add the place to `closed`.

## Looking after it

- Anyone can remove any mark, even as a joke. Not much is lost: the thing is still there, and someone will notice it again.
- If someone fills the map with nonsense, this clears an area:

  ```sh
  npx wrangler d1 execute DB --remote --command "DELETE FROM marks WHERE lat BETWEEN 46.04 AND 46.05 AND lon BETWEEN 14.50 AND 14.51"
  ```

- The advice shown with each kind (needles, broken glass, storms) is general. Check what your town says, and change it in `public/words.js`.
- To take everything down: `npx wrangler delete`, then `npx wrangler d1 delete DB`.

## Changing it

- Languages: `public/words.js`. The page follows the language of the browser.
- Kinds of marks: `DAYS` in `src/worker.js`, `ICONS` in `public/app.js`, and `kinds` in `public/words.js`.
- `npm test` runs the tests.

## License

The code is in the public domain ([Unlicense](LICENSE)). Use it as you like. There is no need to ask, or to mention anyone.

The map itself has to keep its line “Protomaps © OpenStreetMap”: the data comes from the contributors of [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), by way of [Protomaps](https://protomaps.com). [Leaflet](https://leafletjs.com) and [protomaps-leaflet](https://github.com/protomaps/protomaps-leaflet) have their own licenses, which `npm run map` copies next to them.
