# Room server for playing with friends

Passes messages between up to 8 browsers per room. It stores nothing and runs on Cloudflare's **free** plan. When the free daily allowance is used up, rooms stop working until 00:00 UTC; the free plan does not bill you. The allowance is roughly 5 hours a day with 8 people driving, longer with fewer.

## Set it up once

`wrangler.jsonc` in the main folder runs the game page and the rooms as one Cloudflare Worker called `game`.

1. Create a free account at https://dash.cloudflare.com/sign-up (choose the Free plan).
2. Under Workers & Pages, create an application from this GitHub repository with the name `game`. Leave the build command empty; the deploy command is `npx wrangler deploy`.
3. Put the address it shows into `public/js/config.js` as `ROOM_SERVER` and push to `main`. Later pushes to `main` update it by themselves.

Only the Worker's own page and the pages listed under `ORIGINS` in `wrangler.jsonc` may use the rooms.

To run the rooms alone, without the game page, deploy this folder instead (`npx wrangler deploy` in here); it has its own `wrangler.jsonc`.

## Without any account

`npm start` in the main folder runs the game and the rooms on your own computer. People on the same home network can join at `http://<your computer's address>:8080`.

## Files

`room.js` holds the rules of a room, `worker.js` runs it on Cloudflare, `ws.js` and `../server.mjs` run it on your own computer. `node tools/smokenet.mjs` checks everything with three browsers.
