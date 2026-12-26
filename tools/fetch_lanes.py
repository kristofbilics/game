"""Lane counts, widths and markings from OpenStreetMap (ODbL) -> $MAP_SRC/osm/ways.json. Overture leaves these tags out."""
import os,urllib.request,urllib.parse
from common import SRC
Q='[out:json][timeout:90];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$"](46.955,16.215,47.505,17.03);out ids tags;'
os.makedirs(SRC+'/osm',exist_ok=True)
r=urllib.request.urlopen(urllib.request.Request('https://overpass.kumi.systems/api/interpreter',urllib.parse.urlencode({'data':Q}).encode(),{'User-Agent':'road-data-check/1.0'}),timeout=110)
open(SRC+'/osm/ways.json','wb').write(r.read())
