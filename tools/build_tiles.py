"""Buildings (style, colour, height, roof), ground areas, trees, signs -> 4 km packs; places.json for search."""
import numpy as np, shapely, collections, json, math, re, pickle, hashlib
from shapely import wkb
from shapely.geometry import Polygon, LineString, Point, box
from shapely.strtree import STRtree
from scipy.spatial import cKDTree
from common import *
rng=np.random.default_rng(9700)
C=np.load(SRC+'/cls.npy'); sat=np.load(SRC+'/sat.npy').astype(np.float32)
def cls_at(x,z): return C[int(min(8191,max(0,(z+HALF)/7.8125))),int(min(8191,max(0,(x+HALF)/7.8125)))]
def hexc(s):
    s=s.lstrip('#'); s=''.join(c*2 for c in s) if len(s)==3 else s
    try: return tuple(int(s[i:i+2],16) for i in(0,2,4))
    except ValueError: return None
def pick(p): return p[rng.integers(len(p))]
# style ids shared with js/buildings.js
HOUSE,PANEL,OLD,INDUST,RETAIL,CHURCH,SHED,PUBLIC,FARM,GLASS=range(10)
FLAT,GABLE,HIP,PYR,SKIL=range(5)
W_HOUSE=['f1ead8','efe0b9','e9d3a0','f3efe6','e8c99a','dfd6c4','e6b98f','d9dcc0','ecd9d0','f5f2ea','d8c7a8','cfd6c8','e3cf8d','e9e4da','d6b48a','bfc9b0','c9bfae']
W_AT=['f6f4ee','f2e2a8','f0d08a','f4efe2','e9b98a','dfe6cf','f3dcc4','f7f6f2','cfdad8','eac7a0']
W_OLD=['e8cf8f','ecd9a6','e2b977','d9a66b','e9dcc2','dcb79a','cfa58a','e6cfc0','c9c3a4','d7c9b0','f0e6cf','d6d0c4','c98f70','b9c0a8','e4c36f','d8b8a8']
W_PANEL=['e6dcc6','ead9ae','dfb98c','d9d9d2','c9d3c0','e2c7a8','efe6d2','d8b0a0','c6cdd2','e9d08c','b9c7b2']
W_IND=['d8dadb','c7cbcd','e6e6e2','b8bfc4','9fa9b0','d9d3c4','8fa3b3','cfd2cf']
W_PUB=['ead7a4','e6dfcf','d9c49a','efe9da','d8cfc0','e2bd8b']
R_RED=['9c4a32','a9573b','8c4230','b2654a','96503c','7d3d2e','a86248']; R_GREY=['6b6763','7b7772','5a5856','857f78','6e625a']; R_BROWN=['6e4636','7c5443','5e3f33']
BR={ # brand walls / fascia
 'tesco':('e9e9e6','1f4fa0'),'lidl':('dfe2e4','1458b8'),'aldi':('e2e2df','1c2f6e'),'penny':('d9d6d0','c8102e'),'spar':('e8e8e4','0f7a3d'),'interspar':('e8e8e4','0f7a3d'),'metro':('f0f0ee','123a86'),
 'coop':('ece6da','d8232a'),'billa':('f0e9cf','d8232a'),'hofer':('e2e2df','1c2f6e'),"mcdonald's":('4a4d46','f2b705'),'kfc':('e8e2da','b01020'),'obi':('f1ede6','f07d00'),'praktiker':('e9e4d8','2359a8'),'jysk':('e8eaec','123a86'),'shell':('eeeeea','f2c400'),'mol':('f0f0ee','2e8b3d'),'omv':('eef0f2','0a3a82'),'dm':('f2f2f0','2b3b90'),'rossmann':('f2f2f0','c3002d'),'decathlon':('e6e9ec','0b6fb8'),'savaria plaza':('e2d3b8','a03a2c'),'szombathely center':('d8d9d6','8f2a35'),'family center':('dcd8cf','c2402c'),'cba':('ece9e2','c22026'),'reál':('ece9e2','c22026'),'müller':('f3efe6','e07b1a'),'euronics':('eceff2','1b3f94'),'media markt':('dedede','cc1d1d'),'möbelix':('e8e4dc','c22026'),'xxxlutz':('e8e4dc','c22026'),'bauhaus':('e8e4dc','c22026')}
# hand notes on well-known buildings: wall, roof colour, floors, style, roof shape
LM={
 'Püspöki palota':('e9cf8e','8a4a38',3,OLD,HIP),'Megyeháza':('e6d3a3','8f4b38',3,OLD,HIP),'Polgármesteri Hivatal Szombathely':('e9dcbc','8a4a38',3,OLD,HIP),
 'Savaria Nagyszálló':('efe3c6','6e625a',4,OLD,HIP),'Batthyány-palota':('e5c98d','8a4a38',3,OLD,HIP),'Savaria Múzeum':('ecd9a4','8f4b38',2,OLD,HIP),
 'Szombathelyi Képtár':('d9d6cd','6b6763',3,PUBLIC,FLAT),'Isis center':('4b5b8c','55585c',8,GLASS,FLAT),'MMIK':('b9a78c','6b6763',4,PUBLIC,FLAT),
 'Weöres Sándor Színház':('ece9e2','85888a',4,PUBLIC,FLAT),'Savaria plaza':('e2d3b8','8d8f90',2,RETAIL,FLAT),'Arena Savaria':('c9ced2','aeb4b8',4,INDUST,FLAT),
 '14 emeletes lakóház':('dcd8cc','6b6763',15,PANEL,FLAT),'Kopfensteiner-bérpalota':('dfc08c','8a4a38',4,OLD,HIP),'Szombathelyi Városi Bíróság':('e6d2a5','8a4a38',3,OLD,HIP),
 'Premontrei Rendi Szent Norbert Gimnázium':('efd37c','8a4a38',3,OLD,HIP),'Berzsenyi Dániel Könyvtár':('d8d2c4','6b6763',3,PUBLIC,FLAT),'Borostyánkő Áruház':('d6cfc0','6b6763',3,RETAIL,FLAT),
 'Centrum Áruház':('cfc8ba','6b6763',4,RETAIL,FLAT),'Forum Hotel':('e6d6b4','8a4a38',4,OLD,HIP),'Garabonciás':('d8c9a8','8a4a38',3,OLD,HIP),'Széll Ödön-ház':('e6e1d7','7c5443',3,OLD,HIP),
 'Ernuszt-kastély':('ead9a8','8f4b38',2,OLD,HIP),'Gothard-kastély':('ead9a8','8f4b38',2,OLD,HIP),'Smidt Múzeum':('e8c98a','8f4b38',2,OLD,HIP),'Szegedy-ház':('dcb79a','8a4a38',3,OLD,HIP),
 'Vas Megyei Levéltár':('e8d5a0','8f4b38',2,OLD,HIP),'Kazó-ház':('e4c36f','8a4a38',3,OLD,HIP),'Hotel Claudius':('d8cdb8','6b6763',5,PUBLIC,FLAT),'Park Hotel Pelikán':('e8cf98','8a4a38',3,OLD,HIP),
 # Kőszeg, Sárvár, Körmend, Vasvár, Bük, Csepreg, Vép, Güssing, Lockenhaus, Schlaining ...
 'Felső vár':('e9dcb8','8a4a38',3,OLD,HIP),'Sgrafittós-ház':('d9cdb4','8a4a38',2,OLD,GABLE),'Festetics-Chernel palota':('e8d29a','8a4a38',2,OLD,HIP),'Európa ház':('e3b98a','8a4a38',2,OLD,HIP),
 'Jurisich Miklós Gimnázium és Középiskolai Kollégium':('e6cf96','8a4a38',3,OLD,HIP),'Budaker Gusztáv Alapfokú Művészeti Iskola':('e4c98f','8a4a38',2,OLD,HIP),
 'Nádasdy-vár':('efe8d6','8f4b38',3,OLD,HIP),'Sárvári Közös Önkormányzati Hivatal':('ecd9a4','8a4a38',2,OLD,HIP),'Sárvár Aréna':('d9dcdd','8d9194',3,INDUST,FLAT),
 'Batthyány-kastély':('ecdcae','8f4b38',3,OLD,HIP),'Sala Terrena Galéria (Levéltár)':('ecdcae','8f4b38',2,OLD,HIP),'Batthyány Örökségközpont, Színházterem':('ecdcae','8f4b38',2,OLD,HIP),
 'Domonkos kolostor':('eee2c4','8f4b38',2,OLD,HIP),'Városháza':('ead39a','8a4a38',2,OLD,HIP),'Franziskanerkloster':('efe2bf','8a4a38',2,OLD,HIP),'Kastell Batthyány':('ecd9a0','8a4a38',2,OLD,HIP),'Schloss Draskovich':('ecd9a0','8a4a38',2,OLD,HIP),
 'Burghotel Lockenhaus':('b9ac94','7c5443',4,OLD,HIP),'Burg Schlaining':('c4b89e','8a4a38',4,OLD,HIP),'Burghotel Schlaining':('e2d3ae','8a4a38',2,OLD,HIP),'Burgspiele Güssing':('b5a68c','7c5443',3,OLD,HIP),'Witwenturm':('b5a68c','7c5443',3,OLD,HIP),'Rauchfeuerturm':('b5a68c','7c5443',4,OLD,PYR)}
# churches: towers, tower height (m), cap (0 baroque, 1 spire, 2 pyramid), wall
CH={'Sarlós Boldogasszony Székesegyház':(2,58,0,'efdfae'),'Jáki Szent György apátsági templom':(2,31,2,'cbb994'),'Hangversenyterem':(2,27,0,'a9553c'),'Szent Márton-templom':(1,42,0,'eed9a0'),'Árpád-házi Szent Erzsébet-templom':(1,44,0,'ead6a4'),
 'Szent Jakab-templom':(1,38,0,'eee0ba'),'Szent Imre-templom':(1,42,0,'f0e8d4'),'Szent László király templom':(1,38,0,'efe0b4'),'Klosterkirche Mariä Heimsuchung':(1,40,0,'f0e4c0'),'Szent Kereszt felmagasztalása templom':(1,36,0,'eee2c4'),'Szent Miklós-templom':(1,36,0,'efe2c0')}
B=load('building'); G_=shapely.from_wkb([x['geometry'] for x in B])
parts=load('building_part'); pg=shapely.from_wkb([x['geometry'] for x in parts]); pt=STRtree(pg)
keep=[]
for i,(x,g) in enumerate(zip(B,G_)):
    if x['is_underground']: continue
    if x['has_parts']:
        q=pt.query(g,predicate='intersects'); a=sum(pg[j].intersection(g).area for j in q if (parts[j]['height'] or parts[j]['num_floors']))
        if a>g.area*.6: 
            for j in q:
                if parts[j]['height'] or parts[j]['num_floors']: keep.append((dict(parts[j],names=x['names'] if j==q[0] else None,class_=x['class'],part=1),pg[j]))
            continue
    keep.append((x,g))
D=[]
for x,g in keep:
    c=x.get('class_',x.get('class')); st=x.get('subtype')
    if c in('roof','carport','parking'): c='carport'
    for p in shapely.get_parts(g):
        if p.geom_type!='Polygon': continue
        rs=[np.c_[xz(np.array(q.coords)[:,0],np.array(q.coords)[:,1])] for q in [p.exterior]+[k for k in p.interiors if k.length>2e-4]]
        P=Polygon(rs[0],rs[1:]).simplify(.25)
        if not P.is_valid: P=P.buffer(0)
        if P.geom_type!='Polygon' or P.area<6: continue
        ct=P.centroid
        if math.hypot(ct.x,ct.y)>30300: continue
        D.append(dict(x=x,P=shapely.geometry.polygon.orient(P,1),c=c,st=st,cx=ct.x,cz=ct.y,area=P.area,name=(x['names'] or {}).get('primary') if x['names'] else None))
print(len(D),'footprints')
import sys
if 'foot' in sys.argv: pickle.dump([(shapely.to_wkb(d['P']),d['cx'],d['cz'],d['c'],d['x']['id']) for d in D],open(SRC+'/foot.pkl','wb')); sys.exit()  # input of photo_houses.py
XY=np.array([(d['cx'],d['cz']) for d in D]); A=np.array([d['area'] for d in D]); T=cKDTree(XY)
# satellite mean colour + redness
ix=np.clip((XY+HALF)/10,1,6398); xi=ix.astype(int)
S=sat[xi[:,1],xi[:,0]]; S3=sum(sat[xi[:,1]+a,xi[:,0]+b] for a in(-1,0,1) for b in(-1,0,1))/9
red=(S[:,0]-(S[:,1]+S[:,2])/2)/(S.sum(1)/3+8)
nb=T.query(XY,k=6,distance_upper_bound=90)[1]; nb[nb==len(D)]=0; redn=red[nb].mean(1)
bright=S.mean(1); print('red pct',np.percentile(red,[5,25,50,75,95]))
# floor imputation from tagged neighbours
fl=np.array([d['x']['num_floors'] or 0 for d in D]); kn=np.flatnonzero((fl>1)&np.array([d['c'] in('apartments','dormitory') for d in D])); KT=cKDTree(np.c_[XY[kn],A[kn]*.6])
townR=[((0,0),650,1500),((-9290,-17460),0,0)]
divs=[]; 
for x in load('division'):
    if x['subtype'] in('locality','neighborhood','macrohood','microhood'):
        g=wkb.loads(x['geometry']); a,b=xz([g.x],[g.y])
        if math.hypot(a[0],b[0])<R: divs.append((x['names']['primary'],x['subtype'],x['class'] or '',float(a[0]),float(b[0]),x['country']))
twn=[d for d in divs if d[2] in('town','city')]; print('towns',[t[0] for t in twn])
TW=np.array([[t[3],t[4]] for t in twn]); CORE={'Szombathely':520,'Kőszeg':480,'Sárvár':430,'Körmend':430,'Vasvár':330,'Güssing':330,'Csepreg':300,'Bük':260,'Vép':200}
LOC=[d for d in divs if d[1]=='locality']; LT=cKDTree(np.array([d[3:5] for d in LOC]))
dens=np.array([len(q) for q in T.query_ball_point(XY,70)])
# street photos (photo_houses.json): real wall colour, roof colour and height; other houses borrow from photographed neighbours
import os
def rgb(L,a,b):
    y=(L+16)/116; f=np.array([y+a/500,y,y-b/200]); x=np.where(f>.2069,f**3,(f-16/116)/7.787)*[.9505,1,1.089]; l=np.clip(np.array([[3.2406,-1.5372,-.4986],[-.9689,1.8758,.0415],[.0557,-.204,1.057]])@x,0,1); c=np.where(l<=.0031308,12.92*l,1.055*l**(1/2.4)-.055); return tuple(int(v*255+.5) for v in c)
# walls are measured mostly in shade under a blue sky and roofs mirror it, so both read too cold: plaster is cream, tiles are terracotta
def wallrgb(m):
    L=min(95,max(50,84+(m[0]-WL)*.55)); k=min(1.7,L/max(m[0],25))*.95; a,b=(m[1]-.5)*.9,m[2]+5; b*=.8 if b<0 else 1; q=min(1,38/max(1,math.hypot(a,b)*k)); return rgb(L,a*k*q,b*k*q)
def roofrgb(m): L=min(62,max(24,30+(m[0]-30)*.7)); k=L/max(m[0],15); red=m[1]>6; return rgb(L,min(30,m[1]*k*(1.35 if red else .8)),max(0,min(32,(m[2]+5)*k*(1.4 if red else .8))))
PH={}; pf=os.path.join(os.path.dirname(os.path.abspath(__file__)),'photo_houses.json')
for o in (json.load(open(pf)) if os.path.exists(pf) else []): PH[(o[0],o[1],o[2])]=o
WL=float(np.median([o[4][0] for o in PH.values()])) if PH else 56.
roads=pickle.load(open(SRC+'/roads.pkl','rb')); RL=[LineString(p) for c,w,p,_,_ in roads if c<8]; RT=STRtree(RL)
import collections
out=[]
for i,d in enumerate(D):
    x,P,c,st,a=d['x'],d['P'],d['c'],d['st'],d['area']; nmz=d['name'] or ''
    r=math.hypot(d['cx'],d['cz']); mr=np.array(P.minimum_rotated_rectangle.exterior.coords); e1,e2=np.hypot(*(mr[1]-mr[0])),np.hypot(*(mr[2]-mr[1])); lo,sh=max(e1,e2),min(e1,e2); fill=a/max(1,e1*e2)
    k=np.argmin(np.hypot(*(TW-XY[i]).T)); td=math.hypot(*(TW[k]-XY[i])); city=twn[k][2]=='city'; cr=CORE.get(twn[k][0],300); core=(r<520) if city else td<cr; mid=(r<1300) if city else td<cr*2
    vd,vi=LT.query(XY[i]); aut=LOC[vi][5]=='AT'; vill=LOC[vi][2] in('village','town') and vd<170
    g=cls_at(d['cx'],d['cz']); f=0; roof=None; rc=None; wc=None; s=None
    tile=lambda: hexc(pick(R_RED if redn[i]>.10 or (redn[i]>.02 and rng.random()<.6) else R_BROWN if rng.random()<.45 else R_GREY))
    if c in('church','cathedral','chapel','monastery','synagogue','wayside_shrine') or (st=='religious' and a<3000) or nmz=='Hangversenyterem' or re.search(r'templom\b|kirche\b|kápolna\b|kapelle\b',nmz,re.I) and 'ház' not in nmz: s=CHURCH; roof=GABLE; h=max(5,min(15,4+math.sqrt(a)*.32)); wc=pick(['f0e4c2','ecd9a4','f3efe4','e8dcc0','efe9da']); f=1
    elif c in('garage','garages','shed','carport','hut','outbuilding','cabin','kiosk','service','transformer_tower','toilets','allotment_house') or a<38: s=SHED; f=1; h=2.6+rng.random()*.6; roof=FLAT if c in('garages','carport','service') or a>60 else pick([GABLE,FLAT,SKIL,GABLE]); wc=pick(W_HOUSE+['b8ada0','9a8f84'])
    elif c in('greenhouse',): s=GLASS; f=1; h=4; roof=GABLE; wc='c9d8d4'
    elif c in('barn','farm_auxiliary','farm','stable','cowshed','sty','silo','agricultural') or st=='agricultural': s=FARM; f=1; h=4+min(4,sh*.12); roof=GABLE; wc=pick(['d9d0bf','c9c0b0','e6dfd0','b9ada0'])
    elif c in('retail','supermarket','commercial','kiosk','mall') and (a>500 or not core): s=RETAIL; f=1 if a<9000 else 2; h=5+min(4,a/2500); roof=FLAT; wc=pick(W_IND+W_PUB)
    elif c in('industrial','warehouse','manufacture','hangar','factory') or (c is None and a>420 and g==5): s=INDUST; f=1; h=5.5+min(6,math.sqrt(a)*.07); roof=FLAT if a>700 else GABLE; wc=pick(W_IND)
    elif c in('apartments','dormitory') and not core and (a>170 or fl[i]>3): s=PANEL; f=4; roof=FLAT if fill>.55 and mid|city else HIP; wc=pick(W_PANEL)
    elif c in('school','kindergarten','university','college','hospital','office','public','civic','government','library','train_station','hotel','fire_station','police','townhall','post_office') : s=OLD if core or (mid and a<900) else PUBLIC; f=2 if a<700 else 3; roof=HIP if s==OLD or redn[i]>.1 else FLAT; wc=pick(W_PUB)
    elif core and (a>70 or dens[i]>14): s=OLD; f=(3 if r<330 and a>200 else 2) if city else (2 if a>140 else 1); roof=HIP if fill<.72 or a>450 else GABLE; wc=pick(W_OLD)
    elif vill and a>130 and c in(None,'residential','house'): s=OLD; f=1 if rng.random()<.6 else 2; roof=GABLE if fill>.6 else HIP; wc=pick(W_OLD)
    elif mid and a>210 : s=OLD; f=2 if rng.random()<.8 else 3; roof=HIP if fill<.75 else GABLE; wc=pick(W_OLD)
    elif a>520 and c is None: s=INDUST if g in(5,1,0) else PUBLIC; f=1 if s==INDUST else 2; h=6.5; roof=FLAT if redn[i]<.12 else GABLE; wc=pick(W_IND if s==INDUST else W_PUB)
    else:
        s=HOUSE; f=1 if rng.random()<(.72 if a>75 else .85) else 2; sq=lo/max(sh,1)<1.35 and fill>.78 and a<190
        roof=HIP if sq and rng.random()<.62 else GABLE if fill>.6 else HIP; wc=pick(W_AT if aut else W_HOUSE)
        if aut and a>90: f=2 if rng.random()<.6 else 1
    if fl[i]: f=int(fl[i])
    elif s==PANEL:
        dd,q=KT.query([d['cx'],d['cz'],a*.6],distance_upper_bound=330)
        if q<len(kn): f=int(fl[kn[q]])
        elif city and a>330: f=5
        elif not city: f=3
        if f>6: roof=FLAT
    if s in(HOUSE,OLD,PANEL,PUBLIC): fh={HOUSE:2.8,OLD:3.7,PANEL:2.8,PUBLIC:3.4}[s]; h=f*fh+(.7 if s!=PANEL else 1.1)
    elif fl[i]>1: h=f*3.4+.8
    if s in(FARM,SHED,HOUSE,OLD) and rc is None: rc=tile()
    if roof==FLAT or a>420 and s in(INDUST,RETAIL,FARM):
        m=S3[i] if a>900 else S[i]; m=m/255; m=np.clip(m**.72*1.12,.12,.93); rc=tuple(int(v*255) for v in m)
        if roof!=FLAT and redn[i]>.12: rc=tile()
    if rc is None: rc=tile()
    lw=nmz.lower(); acc=None
    if re.search(r'kastély|schloss|kúria|kastell',lw) and s!=CHURCH and a>180: s=OLD; f=2; roof=HIP; wc=pick(['ead9a8','ecd6a0','efe4c8','e6cf98']); rc=hexc(pick(R_RED)); h=f*3.9+1
    if nmz in CH: wc=CH[nmz][3]
    for b,(w,ac) in BR.items():
        if s in(RETAIL,INDUST,PUBLIC,SHED,HOUSE,PANEL) and re.search(r'(^|\W)'+re.escape(b)+r'($|\W)',lw): wc=w; acc=ac; s=RETAIL; roof=FLAT; f=1; h=max(h,5.2); break
    if nmz in LM: w,rr,f,s,roof=LM[nmz]; wc=w; rc=hexc(rr); h=f*{GLASS:3.5,PANEL:2.8}.get(s,3.8)+1
    if x.get('height') and 2<x['height']<70 and s!=CHURCH: h=x['height']; roof=roof if roof==FLAT or h<14 else HIP if s==OLD else FLAT; h-= (min(4,sh*.3) if roof!=FLAT and h>7 else 0)
    if x['facade_color'] and hexc(x['facade_color']) and nmz not in LM: wc='%02x%02x%02x'%tuple(int(v*.75+45) for v in hexc(x['facade_color']))
    if x['roof_color'] and hexc(x['roof_color']): rc=tuple(int(v*.7+25) for v in hexc(x['roof_color']))
    rs={'flat':FLAT,'gabled':GABLE,'hipped':HIP,'half_hipped':HIP,'pyramidal':PYR,'skillion':SKIL}.get(x['roof_shape'])
    if rs is not None and s!=CHURCH and nmz not in LM: roof=rs
    if a>2500 and roof==GABLE: roof=FLAT
    if not acc: 
        q=hexc(wc); j=rng.integers(-7,8); wc='%02x%02x%02x'%tuple(max(0,min(255,v+int(j))) for v in q)
    o=PH.get((x['id'],round(d['cx']),round(d['cz']))); wc=hexc(wc); d['ph']=0
    if o:
        d['ph']=o[3]; wc=wallrgb(o[4]) if s!=GLASS else wc
        if o[5] and s!=CHURCH and not x.get('height'):
            fh={HOUSE:2.8,OLD:3.7,PANEL:2.8,PUBLIC:3.4}.get(s); rise=0 if roof==FLAT else min(5,sh*.36)
            see=lambda e:np.median([math.log(max(e,1.5+(e+rise-1.5)*q/(q+sh/2))/max(1.6,t)) for q,t in o[5]])     # expected against measured roof line
            if fh and not fl[i]:
                f=min(range(1,(16 if s==PANEL else 4 if s==HOUSE else 7)),key=lambda n:abs(see(n*fh+(.7 if s!=PANEL else 1.1)))+.04*abs(n-f)); h=f*fh+(.7 if s!=PANEL else 1.1)
            if fh: h=min((h*k for k in np.arange(.86,1.17,.03)),key=lambda e:abs(see(e)))
            elif s!=SHED: h=min(np.arange(2.8,22,.2),key=lambda e:abs(see(e)))
        if roof!=FLAT and o[5] and not x['roof_color']:
            t=max(q[1] for q in o[5]); q=[c for n,c in enumerate(o[6]) if c and h+.5<n+1.25<t-.3]
            if q and abs(q[0][0]-o[4][0])+abs(q[0][1]-o[4][1])+abs(q[0][2]-o[4][2])>9: rc=roofrgb(np.mean(q,0)); d['prc']=float(np.mean(q,0)[1])
    d.update(s=s,h=h,f=f,roof=roof,wc=wc,rc=rc,acc=hexc(acc) if acc else (0,0,0),shop=0,mh=x.get('min_height') or 0,core=core)
if PH:
    GR={HOUSE:0,OLD:0,FARM:0,SHED:0,PANEL:1,PUBLIC:2,RETAIL:3,INDUST:3}; r2=np.random.default_rng(77)
    for g in range(4):
        K=[i for i,d in enumerate(D) if d['ph'] and GR.get(d['s'])==g]
        if len(K)<12: continue
        KT2=cKDTree(XY[K]); T_=[i for i,d in enumerate(D) if not d['ph'] and GR.get(d['s'])==g and not (D[i]['x']['facade_color']) and not (D[i]['name'] in LM) and not any(d['acc'])]; q=KT2.query(XY[T_],k=min(14,len(K)))[1]
        for i,j in zip(T_,q):
            j=j[:max(5,int(r2.integers(5,15)))]; o=D[K[j[r2.integers(len(j))]]]; d=D[i]; e=int(r2.integers(-6,7)); d['wc']=tuple(max(0,min(255,v+e)) for v in o['wc'])
            if g==0 and d['s'] in(HOUSE,OLD) and not fl[i]:
                n=[D[K[k]] for k in j if D[K[k]]['s']==d['s']]
                if len(n)>=3: f=n[r2.integers(len(n))]['f']; f=min(f,2) if d['area']<70 else f; d['h']=f*{HOUSE:2.8,OLD:3.7}[d['s']]+.7; d['f']=f
    # pitched roofs: the satellite says red or grey, photographed roofs nearby give the shade
    for red_ in(0,1):
        K=[i for i,d in enumerate(D) if 'prc' in d and (d['prc']>7)==bool(red_)]; T_=[i for i,d in enumerate(D) if 'prc' not in d and d['roof']!=FLAT and d['s'] in(HOUSE,OLD,SHED,FARM) and not D[i]['x']['roof_color'] and D[i]['name'] not in LM and (d['rc'][0]>d['rc'][2]*1.45)==bool(red_)]
        print('roofs red' if red_ else 'roofs grey',len(K),'->',len(T_),'median',np.median([D[i]['rc'] for i in K],0) if K else '')
        if len(K)<12: continue
        q=cKDTree(XY[K]).query(XY[T_],k=min(12,len(K)))[1]
        for i,j in zip(T_,q): e=int(r2.integers(-5,6)); D[i]['rc']=tuple(max(0,min(255,v+e)) for v in D[K[j[r2.integers(len(j))]]]['rc'])
    print('photographed',sum(d['ph']>0 for d in D),'roof colour from photo',sum('prc' in d for d in D),'floors',collections.Counter(d['f'] for d in D if d['ph']))
print('styles',collections.Counter(d['s'] for d in D),'roofs',collections.Counter(d['roof'] for d in D),'floors',collections.Counter(d['f'] for d in D if d['s']==PANEL))
# ---- nothing stands on a carriageway: canopies are raised, houses trimmed back to the kerb
LF=pickle.load(open(SRC+'/lifts.pkl','rb')); RS=[] # ground-level pieces only: a building may stand under a viaduct
for i,r in enumerate(roads):
    if r[0]>7: continue
    run=[]
    for p,l in zip(r[2],LF[i]):
        if l<.3: run.append(tuple(p)); continue
        if len(run)>1: RS.append((r,run))
        run=[]
    if len(run)>1: RS.append((r,run))
RB=shapely.buffer([LineString(p) for _,p in RS],[r[1]/2+(.35 if r[0]<7 else .15) for r,_ in RS]); RBT=STRtree(RB)
near=collections.defaultdict(list); q=RBT.query([d['P'] for d in D],predicate='intersects')
for i,j in zip(*q): near[i].append(j)
cut=drop=can=0; add=[]; gone=set()
for i,d in enumerate(D):
    if d['c']=='carport' and (i in near or d['area']>70) and d['area']<2500 and d['f']<=1: d.update(mh=4.4,h=5.0,roof=FLAT); can+=1; continue
    if i not in near or d['mh']>3.5: continue
    g=d['P'].difference(shapely.union_all(RB[near[i]])); g=g.buffer(-.35,join_style='mitre').buffer(.35,join_style='mitre'); ps=[shapely.geometry.polygon.orient(p.simplify(.12),1) for p in shapely.get_parts(g) if p.geom_type=='Polygon' and p.area>7]
    slim=lambda p:p.buffer(-1.6).is_empty
    if not slim(d['P']): ps=[p for p in ps if not slim(p)] # no leftover slivers
    if sum(p.area for p in ps)<.4*d['P'].area: gone.add(i); drop+=1; continue
    cut+=1; ps.sort(key=lambda p:-p.area); d['P']=ps[0]
    for p in ps[1:]:
        if not p.buffer(-2.5).is_empty: add.append(dict(d,P=p,name=None,cx=p.centroid.x,cz=p.centroid.y,area=p.area,acc=(0,0,0),shop=0))
D=[d for i,d in enumerate(D) if i not in gone]+add
print('off the road: trimmed',cut,'extra parts',len(add),'dropped',drop,'canopies raised',can)
# Szombathely town hall: the source stacks one box per storey and has no base under them. One lifted tower and
# a two-storey base instead, both drawn by hall() in worker.js; the wing towards Kossuth Lajos utca belongs to it.
HALLID='ad1effd0-25b9-4bb5-b86b-6e0347957b99'; WING=('8e045017-4789-4b20-9dc3-72549c431bbf','6f22b28b-2e22-454e-b8ba-75702da7237c'); HP=next(Polygon(np.c_[xz(*np.array(g.exterior.coords).T)]) for x,g in zip(B,G_) if x['id']==HALLID)
fl_=[d for d in D if d['x'].get('part') and d['x'].get('building_id')==HALLID]; tw=next(d for d in fl_ if d['mh']>11 and d['x']['height']==25.5)
at_=next(i for i,d in enumerate(D) if d is fl_[0]); D=[d for d in D if not any(d is q for q in fl_)]; con=dict(s=10,roof=FLAT,rc=(150,146,138),wc=(186,180,167),acc=(0,0,0),shop=0,core=0,ph=0)
for d in D:
    if d['x']['id'] in WING: d.update(con,h=8.1,f=2,mh=0)
tw={**tw,**con}
D[at_:at_]=[{**tw,'h':27.7,'f':5,'mh':11.5,'name':None},dict(tw,h=8.1,f=2,mh=0,name='Polgármesteri Hivatal',P=shapely.geometry.polygon.orient(HP,1),cx=HP.centroid.x,cz=HP.centroid.y,area=HP.area)]
# signs: named buildings + places on the wall nearest a road
BT=STRtree([d['P'] for d in D]); want=collections.defaultdict(list)
for i,d in enumerate(D):
    if d['name'] and d['s'] not in(CHURCH,) and len(d['name'])<34 and d['c'] not in('service','house') and not re.match(r'^\d',d['name']) and '-ház' not in d['name'] and '(' not in d['name']: want[i].append(d['name'])
SHOP={'shopping','food_and_drink','lodging','services_and_business','sports_and_recreation','arts_and_entertainment','health_care','lifestyle_services','cultural_and_historic'}
srch=[]
for p in load('place'):
    n=(p['names'] or {}).get('primary'); h=(p['taxonomy'] or {}).get('hierarchy') or ['']
    if not n or (p['confidence'] or 0)<.7 or p['operating_status'] not in(None,'open'): continue
    g=wkb.loads(p['geometry']); a,b=xz([g.x],[g.y]); a,b=float(a[0]),float(b[0])
    if math.hypot(a,b)>30000: continue
    if (p['confidence']>.85 or p['brand']) and len(n)<40 : srch.append((n,h[-1] if h else '',a,b))
    if h[0] in SHOP and len(n)<26:
        q=BT.query(Point(a,b),predicate='within')
        if len(q)==0: q=[j for j in BT.query(Point(a,b).buffer(7)) if D[j]['area']>60][:1]
        for j in q[:1]:
            if D[j]['s'] in(OLD,RETAIL,PUBLIC,PANEL,INDUST) and len(want[j])<(1 if D[j]['area']<250 else 3) and not any(n.lower()[:5]==w.lower()[:5] for w in want[j]): want[j].append(n)
sg=[]; bad={'kazánház','villa','főépület','ravatalozó','melléképület','gazdasági épület'}
for i,ns in want.items():
    ns=[n for n in ns if n.lower() not in bad]
    if not ns: continue
    d=D[i]; c=np.array(d['P'].exterior.coords); best=[]
    for u,v in zip(c[:-1],c[1:]):
        L=np.hypot(*(v-u))
        if L<4: continue
        m=(u+v)/2; j=RT.nearest(Point(m)); rd=RL[j].distance(Point(m)); t=(v-u)/L; no=np.array([t[1],-t[0]]); w=RL[j].interpolate(RL[j].project(Point(m))); toward=np.dot(np.array([w.x,w.y])-m,no)>0
        best.append((rd-(min(L,25)*.6)+(0 if toward else 40),u,v,L,no))
    if not best: continue
    best.sort(key=lambda t:t[0]); _,u,v,L,no=best[0]
    if d['s'] in(OLD,PUBLIC,PANEL): d['shop']=1
    for q,n in enumerate(ns):
        m=u+(v-u)*(q+.5)/len(ns); wd=min(L/len(ns)*.86,max(2.2,len(n)*(.62 if d['s'] in(RETAIL,INDUST) else .36)))
        hh=min(1.8,wd/max(4,len(n))*1.9); y=(d['h']-hh*.5-.35) if d['s'] in(RETAIL,INDUST) else min(3.75,d['h']-.5)
        ac=d['acc']; ac=ac if any(ac) else pick([(32,38,48),(120,28,30),(24,66,52),(34,58,110),(70,50,36),(236,232,222)]); sg.append((m[0]+no[0]*.12,m[1]+no[1]*.12,no,wd,hh,y,n,ac))
print('signs',len(sg),'search places',len(srch))
# ground areas clipped to the terrain grid
AR=[]; ACL=dict(plaza=0,pedestrian=0,parking=1,parking_space=1,pitch=2,track=3,playground=4,swimming_pool=6)
def area(kind,g):
    for p in shapely.get_parts(g):
        if p.geom_type!='Polygon': continue
        P=Polygon(*(lambda r:(r[0],r[1:]))([np.c_[xz(np.array(q.coords)[:,0],np.array(q.coords)[:,1])] for q in [p.exterior,*p.interiors]])).simplify(.3).buffer(0)
        x0,y0,x1,y1=P.bounds
        if P.is_empty or math.hypot((x0+x1)/2,(y0+y1)/2)>30300 or P.area<20: continue
        if int((x0+HALF)//CELL)==int((x1+HALF)//CELL) and int((y0+HALF)//CELL)==int((y1+HALF)//CELL): AR.append((kind,shapely.geometry.polygon.orient(P if P.geom_type=='Polygon' else P.convex_hull,1))); continue
        shapely.prepare(P)
        for ii in range(int((x0+HALF)//CELL),int((x1+HALF)//CELL)+1):
            for jj in range(int((y0+HALF)//CELL),int((y1+HALF)//CELL)+1):
                bx=box(ii*CELL-HALF,jj*CELL-HALF,(ii+1)*CELL-HALF,(jj+1)*CELL-HALF)
                q=bx if P.contains(bx) else P.intersection(bx)
                for k in shapely.get_parts(q):
                    if k.geom_type=='Polygon' and k.area>1: AR.append((kind,shapely.geometry.polygon.orient(k,1)))
for n,rows in(('lu',load('land_use')),('in',load('infrastructure')),('wa',load('water'))):
    for x in rows:
        if x['geometry'][1] not in(3,6): continue
        k=5 if n=='wa' and x['class'] not in('swimming_pool','wastewater') else ACL.get(x['class'])
        if k is not None: area(k,wkb.loads(x['geometry']))
print('areas',len(AR),collections.Counter(a[0] for a in AR))
# trees + street furniture points
PT=[]
def pts(k,g):
    for p in shapely.get_parts(g):
        if p.geom_type=='Point': a,b=xz([p.x],[p.y]); PT.append((k,a[0],b[0]))
for x in load('land'):
    if x['class']=='tree': pts(0,wkb.loads(x['geometry']))
    elif x['class']=='tree_row':
        for l in shapely.get_parts(wkb.loads(x['geometry'])):
            if l.geom_type!='LineString': continue
            c=np.array(l.coords); L=LineString(np.c_[xz(c[:,0],c[:,1])])
            for s in np.arange(2,L.length,8.5): q=L.interpolate(s); PT.append((0,q.x,q.y))
K=dict(bus_stop=1,power_tower=2,traffic_signals=3,street_lamp=4,bench=5,power_pole=6,mobile_phone_tower=7,communication_tower=7,water_tower=8,stop=9,give_way=10)
for x in load('infrastructure'):
    if x['class'] in K and x['geometry'][1]==1: pts(K[x['class']],wkb.loads(x['geometry']))
PT=[p for p in PT if math.hypot(p[1],p[2])<30300]; print('points',collections.Counter(p[0] for p in PT))
# fences/hedges/walls
FN=[]
for x in load('infrastructure'):
    if x['class'] in('fence','hedge','wall','city_wall') and x['geometry'][1]==2:
        c=np.array(wkb.loads(x['geometry']).coords); FN.append(({'fence':0,'hedge':1,'wall':2,'city_wall':3}[x['class']],np.array(LineString(np.c_[xz(c[:,0],c[:,1])]).simplify(.3).coords)))
SPECIAL={'Víztorony','Batthyány-kastély','Nádasdy-vár','Felső vár','Arena Savaria','MMIK','Burg Schlaining','Burghotel Lockenhaus','Weöres Sándor Színház'}
# ---- fences and masts off the carriageway
nf=len(FN); F2=[]
for t,c in FN:
    L=LineString(c); j=RBT.query(L,predicate='intersects')
    if len(j): L=L.difference(shapely.union_all(RB[j]))
    F2+=[(t,np.array(p.coords)) for p in shapely.get_parts(L) if p.geom_type=='LineString' and p.length>.8]
FN=F2; j=set(RBT.query([Point(p[1],p[2]) for p in PT],predicate='intersects')[0].tolist()); PT=[p for i,p in enumerate(PT) if not(i in j and p[0] in(2,6,7,8))]
print('fences',nf,'->',len(FN))
# ---- packs
PK=4000; pk=collections.defaultdict(lambda:dict(b=[],a=[],p=[],f=[],s=[]))
key=lambda x,z:(int((x+HALF)//PK),int((z+HALF)//PK)); cell=lambda x,z,k:int((z+HALF-k[1]*PK)//500)*8+int((x+HALF-k[0]*PK)//500)
for d in D: k=key(d['cx'],d['cz']); pk[k]['b'].append((cell(d['cx'],d['cz'],k),d))
for t,P in AR: c=P.centroid; k=key(c.x,c.y); pk[k]['a'].append((cell(c.x,c.y,k),t,P))
for p in PT: k=key(p[1],p[2]); pk[k]['p'].append((cell(p[1],p[2],k),p))
for t,c in FN: m=c[len(c)//2]; k=key(*m); pk[k]['f'].append((cell(*m,k),t,c))
for s in sg: k=key(s[0],s[1]); pk[k]['s'].append((cell(s[0],s[1],k),s))
tot=0; idx=[]
import glob,os
for f in glob.glob(OUT+'/t/*'): os.remove(f)
for k,v in pk.items():
    ox,oz=k[0]*PK-HALF+PK/2,k[1]*PK-HALF+PK/2; o=np.array([ox,oz]); arr={}
    I16=lambda c:np.rint((np.asarray(c)-o)*10).clip(-32000,32000).astype(np.int16)
    def rings(L,pfx):
        n=[];rn=[];v_=[]
        for P in L:
            rr=[np.array(q.coords)[:-1] for q in [P.exterior,*P.interiors]]; n.append(len(rr))
            for q in rr: q=I16(q); rn.append(len(q)); v_.append(np.diff(q,axis=0,prepend=np.zeros((1,2),np.int16)))
        arr[pfx+'n']=np.array(n,np.uint8); arr[pfx+'r']=np.array(rn,np.uint16); w=np.concatenate(v_) if v_ else np.zeros((0,2),np.int16); arr[pfx+'x']=w[:,0].astype(np.int16); arr[pfx+'z']=w[:,1].astype(np.int16)
    b=sorted(v['b'],key=lambda t:t[0]); arr['bc']=np.array([t[0] for t in b],np.uint8); D_=[t[1] for t in b]; rings([d['P'] for d in D_],'b')
    arr['bh']=np.array([min(700,d['h']*10) for d in D_],np.uint16); arr['bm']=np.array([min(250,d['mh']*5) for d in D_],np.uint8); arr['bs']=np.array([d['s']|(d['shop']<<4)|(int(d['core'])<<5) for d in D_],np.uint8); arr['bf']=np.array([d['f'] for d in D_],np.uint8); arr['bt']=np.array([d['roof'] for d in D_],np.uint8)
    for n in('wc','rc','acc'): arr['b'+n]=np.array([d[n] for d in D_],np.uint8).reshape(-1,3).T.ravel()
    a=sorted(v['a'],key=lambda t:t[0]); arr['ac']=np.array([t[0] for t in a],np.uint8); arr['ak']=np.array([t[1] for t in a],np.uint8); rings([t[2] for t in a],'a')
    p=sorted(v['p'],key=lambda t:t[0]); arr['pc']=np.array([t[0] for t in p],np.uint8); arr['pk']=np.array([t[1][0] for t in p],np.uint8); q=I16([t[1][1:] for t in p] or np.zeros((0,2))+o); arr['px']=q[:,0]; arr['pz']=q[:,1]
    f=sorted(v['f'],key=lambda t:t[0]); arr['fc']=np.array([t[0] for t in f],np.uint8); arr['fk']=np.array([t[1] for t in f],np.uint8); arr['fr']=np.array([len(t[2]) for t in f],np.uint16); q=I16(np.concatenate([t[2] for t in f])) if f else np.zeros((0,2),np.int16); arr['fx']=q[:,0]; arr['fz']=q[:,1]
    meta=dict(o=[ox,oz],s=[[c,round(float(s[0]-ox),2),round(float(s[1]-oz),2),round(float(s[2][0]),3),round(float(s[2][1]),3),round(float(s[3]),2),round(float(s[4]),2),round(float(s[5]),2),s[6],'%02x%02x%02x'%tuple(s[7])] for c,s in sorted(v['s'],key=lambda t:t[0])],
      l=[[d['name'],j,*CH[d['name']][:3]] if d['name'] in CH and d['area']>300 else [d['name'],j,1,57,1] if d['name']=='Jézus Szíve templom' and d['area']>1000 else [d['name'],j,0,0,0] for j,d in enumerate(D_) if d['name'] and (d['s']==CHURCH or d['name'] in SPECIAL)])
    tot+=write(f'{OUT}/t/{k[0]}_{k[1]}.bin',arr,meta); idx.append(k)
print('packs',len(idx),tot/1e6,'MB')
RK={'city':0,'town':1,'village':2,'hamlet':3}
seen=set(); pl=[]
for n,t,c,x,z,_ in sorted(divs,key=lambda q:RK.get(q[2],4)):
    if (n,round(x/900)) in seen: continue
    seen.add((n,round(x/900))); pl.append([n,RK.get(c,4),round(x),round(z)])
for d in D:
    if d['name'] and d['name'].lower() not in bad and not re.match(r'^\d',d['name']) and d['c']!='service': srch.append((d['name'],d['c'] or 'building',d['cx'],d['cz']))
s2=[];sn=set()
for n,c,x,z in srch:
    q=(n.lower(),round(x/80),round(z/80))
    if q not in sn: sn.add(q); s2.append([n,c.replace('_',' '),round(x),round(z)])
json.dump(dict(tiles=sorted(idx),towns=pl,poi=s2),open(OUT+'/places.json','w'),ensure_ascii=False,separators=(',',':')); print('towns',len(pl),'poi',len(s2))
