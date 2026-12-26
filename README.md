# Szombathely Drive

A free-roam driving game for Chromium browsers (Chrome, Edge, Brave, Opera). The map is the real street network, buildings, terrain and land use of Szombathely and every town and village within 30 km, including Kőszeg, Sárvár, Körmend, Bük, Vasvár, Csepreg, Rechnitz, Lockenhaus and Güssing.

## Run

```
npm start
```

Open http://localhost:8080. Only Node.js is needed; there is nothing to install or build. The game needs WebGL 2 with hardware acceleration switched on.

## What is in it

- Free drive with NPC traffic, day, evening, night and morning light.
- 17 race events all over the map. Choose laps (1 to 30), opponents (0 to 11), easy, medium or hard, traffic and time of day.
- Race creator: open Map, Race creator, and click roads. Drag a checkpoint to move it, right-click to delete it, click the red line to insert one. Courses are saved in the browser and can be shared as a code.
- Rotating minimap with GPS route and turn instructions. Click the map or search for a street, village or shop to set a destination.
- 16 cars, including the 2011 Chevrolet Cruze and three Formula cars. Every car has its own colour, finish, wheel colour and licence plate.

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
| E | Enter the event you are parked on |
| Esc | Pause |

Gamepads work: triggers, left stick, A handbrake, Y camera, B back to road, View map, Menu pause.

## How accurate is it

Streets, building footprints, terrain, landmarks and forests come from map data. Roof colours are read from satellite imagery. Façade colours and window layouts are not in any open data set, so they are generated from the building's type, size, age zone and position; well-known buildings such as the cathedral and the castles are set by hand.

## Data and licences

- Map data © OpenStreetMap contributors (ODbL) and Overture Maps Foundation.
- Contains modified Copernicus Sentinel-2 data 2026.
- Elevation: AWS Terrain Tiles.
- three.js, MIT licence, in `public/vendor`.

Car names describe the kind of car modelled; the game is not affiliated with their makers.

`tools/README.md` explains how the map data was built and how to run the checks.
