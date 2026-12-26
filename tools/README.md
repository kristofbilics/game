# Map data pipeline

The game ships with prebuilt data in `public/data`. To rebuild it, set `MAP_SRC` to a working folder and run, in order:

1. `fetch_overture.py` reads the Overture Maps release (OpenStreetMap roads, buildings, land use, places) for the area.
2. `fetch_elevation.py` builds the height grid from AWS Terrain Tiles.
3. `fetch_satellite.py` builds the Copernicus Sentinel-2 colour image used to read roof and field colours.
4. `build_roads.py`, `build_ground.py`, `build_tiles.py` write the binary packs.
5. `bundle_tiles.py` joins the tile packs into regional files.
6. `build_signs.py` places signs, signals, crossings and direction boards (`signs.json`) and restores the one-way rule on roundabouts in `roads.bin`.
7. `node build_races.mjs` resolves the event waypoints and writes `races.json`.

Python needs numpy, pandas, pyproj, shapely, pyarrow, pillow and rasterio-style readers; see the imports at the top of each script.

Checks: `node handling.mjs` benches every car (cornering, braking in a turn, handbrake); `node simtraffic.mjs` measures whether traffic stays on asphalt and obeys signals; `node simoff.mjs` does the same for race opponents; `node simrace.mjs [event ids]` races the AI round every event without graphics; `node shot.mjs out.png "<js>"` takes an in-game screenshot with Playwright; `node smoke.mjs` plays through the menus and finishes a race.

Coordinates are metres east (x) and south (z) of 47.2307 N, 16.6218 E.
