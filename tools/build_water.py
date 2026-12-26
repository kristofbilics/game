"""Rivers, canals and streams that are mapped as lines -> water.bin (water areas are in the tile packs). Culverts and parts already drawn as areas are left out."""
import numpy as np, shapely, collections
from shapely import wkb
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree
from common import *
# real channel widths in metres where the map gives none
WID={'Rába':32,'Raab / Rába':28,'Lafnitz / Lapincs':14,'Lapincs':14,'Lafnitz':14,'Pinka':10,'Répce':9,'Rabnitz':8,'Gyöngyös':8,'Gyöngyös-árapasztó':7,'Strem':7,'Strém':7,'Stoober Bach':6,'Zala':7,'Répce-apasztó':9,'Alsó üzemvíz csatorna':14,'Felső üzemvíz csatorna':14,'Malom-csatorna':6}
W=load('water'); areas=[]
def line(c): return np.c_[xz(c[:,0],c[:,1])]
for x in W:
    if x['geometry'][1] in(3,6) and x['class'] not in('swimming_pool','wastewater','sewage'):
        for p in shapely.get_parts(wkb.loads(x['geometry'])): P=Polygon(line(np.array(p.exterior.coords))).buffer(.3); areas.append(P)
T=STRtree(areas); out=[]; ln=collections.Counter()
for x in W:
    if x['geometry'][1]!=2 or x['class'] not in('river','canal','stream') or x['is_intermittent']: continue
    tg=dict(x['source_tags'] or [])
    if tg.get('tunnel') not in(None,'no') or tg.get('covered')=='yes' or (x['level'] or 0)<0: continue
    P=line(np.array(wkb.loads(x['geometry']).coords)); n=(x['names'] or {}).get('primary') or ''
    if np.hypot(P[:,0],P[:,1]).min()>R: continue
    try: w=float(str(tg.get('width','')).replace('m','').replace(',','.'))
    except ValueError: w=0
    w=w if .5<w<80 else WID.get(n) or {'river':8,'canal':6,'stream':3 if n else 2}[x['class']]
    L=LineString(P).simplify(.35); q=T.query(L,predicate='intersects')
    if len(q): L=L.difference(shapely.union_all([areas[j] for j in q]))
    for g in shapely.get_parts(L):
        if g.geom_type=='LineString' and g.length>4: out.append((w,n,np.array(g.coords))); ln[n or x['class']]+=g.length
names=sorted({o[1] for o in out}); q=[np.rint(o[2]*10).astype(np.int32) for o in out]
A=dict(n=np.array([len(p) for p in q],np.uint16),w=np.array([round(o[0]*5) for o in out],np.uint8),nm=np.array([names.index(o[1]) for o in out],np.uint16),x0=np.array([p[0] for p in q],np.int32).ravel())
d=np.concatenate([np.diff(p,axis=0) for p in q]); 
if np.abs(d).max()>32000: raise SystemExit('segment too long')
A['dx']=d[:,0].astype(np.int16); A['dz']=d[:,1].astype(np.int16)
print(len(out),'lines',round(sum(ln.values())/1000),'km',write(OUT+'/water.bin',A,dict(names=names)),'bytes'); print([(k,round(v/1000,1)) for k,v in ln.most_common(22)])
