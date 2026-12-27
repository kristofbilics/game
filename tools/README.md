# Map data pipeline

The game ships with prebuilt data in `public/data`. To rebuild it, set `MAP_SRC` to a working folder and run, in order:

1. `fetch_overture.py` reads the Overture Maps release (OpenStreetMap roads, buildings, land use, places) for the area.
2. `fetch_elevation.py` builds the height grid from AWS Terrain Tiles.
3. `fetch_satellite.py` builds the Copernicus Sentinel-2 colour image used to read roof and field colours.
   `fetch_lanes.py` adds the lane counts, widths and marking tags of the same OpenStreetMap roads from an Overpass server.
4. `build_roads.py`, `build_ground.py`, `build_tiles.py` write the binary packs.
5. `bundle_tiles.py` joins the tile packs into regional files.
6. `build_signs.py` places signs, signals, crossings and direction boards (`signs.json`) and restores the one-way rule on roundabouts in `roads.bin`.
7. `build_water.py` writes the rivers and streams (`water.bin`).
8. `node build_races.mjs` resolves the event waypoints and writes `races.json`.

House colours and heights come from street photos and are kept in `photo_houses.json`, so step 4 works without them being fetched again. To refresh them: `build_tiles.py foot` (footprints), `photo_list.py`, `photo_plan.py` (which photo shows which wall), `photo_measure.py` (about an hour, resumable; needs `ph/det/model.onnx`, the ONNX export of DETR ResNet-50 panoptic, Apache 2.0, for photos Mapillary has not labelled), then `photo_houses.py`.

Python needs numpy, pandas, pyproj, shapely, pyarrow, pillow and rasterio-style readers; see the imports at the top of each script.

Checks: `node handling.mjs` benches every car (cornering, braking in a turn, handbrake); `node simtraffic.mjs` measures whether traffic stays on asphalt and obeys signals; `node simoff.mjs` does the same for race opponents; `node simrace.mjs [event ids]` races the AI round every event without graphics; `node startcheck.mjs` shows how straight and wide every starting grid is; `node simpass.mjs` tests overtaking a slow or parked player; `node simcontact.mjs` rams race cars between walls; `node shot.mjs out.png "<js>"` takes an in-game screenshot with Playwright; `node smoke.mjs` plays through the menus and finishes a race. `node roadcheck.mjs` lists buildings, fences and masts that stand on a carriageway; `node groundcheck.mjs` measures where the terrain rises above the asphalt.
`node smokenet.mjs` drives and races with three browsers in one room; `node roomset.mjs` checks that everyone in a room has the same time of day, traffic and race conditions; `node bumpnet.mjs 45` crashes two friends' cars into each other over a connection with 45 ms delay each way.

Coordinates are metres east (x) and south (z) of 47.2307 N, 16.6218 E.
`node railcheck.mjs [event ids]` checks the race railings: how much of each side is closed, that none stands in the track, and that the AI gets round between them; `node railtraffic.mjs event...` checks that traffic does not drive through them; `node railhit.mjs [car ids]` shows how a car comes off one; `node handling.mjs lap [event:car]` drives keyboard laps (`RAILS=1` puts the railings up). `node tiltcheck.mjs` measures how flat cars lie on side-tilted roads, bridges and ramps; `node memcheck.mjs [drive|race|map|garage]` counts the memory the game holds on a phone (keep the page + GPU figure under about 500 MB, iOS ends pages that grow past a gigabyte); `node railbend.mjs` checks that braking for a bend beats leaning on the railing; `node afterrace.mjs` checks what happens after the finish of a room race: results stay, finished cars are ghosts; `node boardcheck.mjs` compares the gaps in the live standings with the true ones; `node touchcheck.mjs` tests the touch controls and full screen on an emulated iPhone; `node carsheet.mjs out.png id...` pictures cars from four sides.
