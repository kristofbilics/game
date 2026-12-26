# Room server for playing with friends

Passes messages between up to 8 browsers per room. It stores nothing and runs on Cloudflare's **free** plan. When the free daily allowance is used up, rooms stop working until 00:00 UTC; the free plan does not bill you. The allowance is roughly 5 hours a day with 8 people driving, longer with fewer.

## Set it up once

1. Create a free account at https://dash.cloudflare.com/sign-up (choose the Free plan).
2. Click the button, connect GitHub when asked and confirm the suggested settings.

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/kristofbilics/game/tree/main/server)
3. Copy the address it shows, for example `https://savaria-rooms.your-name.workers.dev`. Opening it should say "Savaria Drive room server is running."
4. Put that address into `public/js/config.js` as `ROOM_SERVER` and push to `main`.

Only pages listed under `ORIGINS` in `wrangler.jsonc` may use the server.

## Without any account

`npm start` in the main folder runs the game and the rooms on your own computer. People on the same home network can join at `http://<your computer's address>:8080`.

## Files

`room.js` holds the rules of a room, `worker.js` runs it on Cloudflare, `ws.js` and `../server.mjs` run it on your own computer. `node tools/smokenet.mjs` checks everything with three browsers.
