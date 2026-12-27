# Savaria Drive

A free-roam driving game for Chromium browsers (Chrome, Edge, Brave, Opera). The map is the real street network, buildings, terrain and land use of Szombathely and every town and village within 30 km, including Kőszeg, Sárvár, Körmend, Bük, Vasvár, Csepreg, Rechnitz, Lockenhaus and Güssing.

## Run

```
npm start
```

Open http://localhost:8080. Only Node.js is needed; there is nothing to install or build. The game needs WebGL 2 with hardware acceleration switched on.

## Publish on GitHub Pages

1. Settings > Pages > Build and deployment > Source: **GitHub Actions**. On a free plan the repository has to be public first.
2. Merge to `main`. `.github/workflows/pages.yml` uploads the `public` folder, and every later change on `main` updates the site.

The address is `https://<owner>.github.io/<repository>/`.

## What is in it

- Free drive with NPC traffic that obeys working traffic lights and road signs; day, evening, night and morning light.
- 17 race events all over the map. Choose laps (1 to 30), opponents (0 to 11), easy, medium or hard, traffic and time of day. During a race railings line the course and close the side streets; in free drive they are gone.
- Play with friends: up to 8 people in a private room share the map, the traffic and the races, including computer opponents. Friends can bump into each other. The host sets the time of day and the traffic for everyone in the room. It needs a small free room server, see `server/README.md`; with `npm start` it works on your home network straight away.
- Race creator: open Map, Race creator, and click roads. Drag a checkpoint to move it, right-click to delete it, click the red line to insert one. Courses are saved in the browser and can be shared as a code.
- Rotating minimap with GPS route and turn instructions. Click the map or search for a street, village or shop to set a destination.
- 33 cars: everyday, sport, super, classic, working vehicles and four Formula cars, among them the 2011 Chevrolet Cruze, Ford Mustang GT 5.0 V8, Hyundai Ioniq Electric and Škoda Octavia RS. Every car has its own colour, finish, wheel colour and licence plate.

## Controls

| Key | Action |
| --- | --- |
| W S A D or arrows | Gas, brake and reverse, steer |
| Space | Handbrake |
| M | Map and GPS |
| C | Camera |
| R | Back to the road |
| B | Look back |
| L | Lights |
| T | Time of day |
| G | Race standings: gap to you, gap to the leader, off |
| E | Enter the event you are parked on |
| F | Full screen |
| Esc or P | Pause |

Phones and tablets get buttons on the screen. On an iPhone, Share, Add to Home Screen opens the game without browser bars.

Gamepads work: triggers, left stick, A handbrake, Y camera, B back to road, View map, Menu pause.

## How accurate is it

Streets, building footprints, terrain, landmarks and forests come from map data. Roof colours are read from satellite imagery. Where Mapillary has a usable street photo, the building's wall colour, height, floors and often its roof colour are measured from it (`tools/photo_houses.json`). Other buildings borrow from photographed neighbours of the same kind. Window layouts are generated; well-known buildings such as the cathedral and the castles are shaped by hand.

Traffic lights, stop signs, crossings, speed limits, one-way streets, turn bans and direction boards are placed from map data. Priority-road signs and most give-way signs are inferred from the road classes where nobody has mapped them; light timings are invented.

## Data and licences

- Map data © OpenStreetMap contributors (ODbL) and Overture Maps Foundation.
- House colours and heights derived from street photos by Mapillary contributors, CC BY-SA 4.0. `tools/photo_houses.json` is under the same licence.
- Contains modified Copernicus Sentinel-2 data 2026.
- Elevation: AWS Terrain Tiles.
- three.js, MIT licence, in `public/vendor`.

Car names describe the kind of car modelled; the game is not affiliated with their makers.

`tools/README.md` explains how the map data was built and how to run the checks.
