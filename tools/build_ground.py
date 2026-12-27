"""Terrain heights, satellite ground texture and land-cover class raster."""
import numpy as np, shapely, pickle, collections
from shapely import wkb
from scipy.ndimage import gaussian_filter, minimum_filter
from PIL import Image, ImageDraw, ImageEnhance
from common import *
H=np.load(SRC+'/H.npy'); N=8192; S=N/64000
lu=load('land_use'); la=load('land'); wa=load('water')
def polys(rows,pick):
    for x in rows:
        c=pick(x)
        if c is None or x['geometry'][1] not in(3,6): continue
        for p in shapely.get_parts(wkb.loads(x['geometry'])):
            r=[np.c_[xz(np.array(q.coords)[:,0],np.array(q.coords)[:,1])] for q in [p.exterior,*p.interiors]]
            yield c,p.area,r
sat=np.load(SRC+'/sat.npy')
s=np.asarray(Image.fromarray(sat).resize((N,N),Image.BILINEAR)).astype(np.float32)
lum=gaussian_filter(s.mean(2),2); g=gaussian_filter(s[...,1]-s[...,0],2)
cls=np.where((lum<38)&(g>2),2,np.where(g>6,0,1)).astype(np.uint8)
im=Image.fromarray(cls); d=ImageDraw.Draw(im)
A=dict(farmland=1,meadow=0,vineyard=7,orchard=10,residential=3,garages=5,industrial=5,retail=5,commercial=5,farmyard=5,grass=9,park=9,garden=9,village_green=9,cemetery=11,grave_yard=11,allotments=3,quarry=8,construction=8,brownfield=8,landfill=8,railway=5,school=9,kindergarten=9,university=9,college=9,hospital=9,recreation_ground=9,sports_centre=9,playground=8,plant_nursery=10,camp_site=9,golf_course=9,military=0,religious=9)
order=[1,0,7,10,3,5,8,9,11]
P=sorted(polys(lu,lambda x:A.get(x['class'])),key=lambda t:-t[1])
P+=sorted(polys(la,lambda x:{'forest':2,'wood':2,'scrub':10,'grassland':0,'grass':9,'heath':0,'shrub':10,'bare_rock':8,'sand':8,'scree':8,'wetland':0}.get(x['class'])),key=lambda t:-t[1])
P+=list(polys(wa,lambda x:6 if x['class'] not in('swimming_pool','wastewater') else None))
P.sort(key=lambda t:(t[0]==6,-t[1]))
for c,_,r in P:
    q=[[((x+HALF)*S,(z+HALF)*S) for x,z in k] for k in r]
    if len(q)>1 and _>2e-7: # keep holes
        x0=int(min(a for a,b in q[0]))-1;y0=int(min(b for a,b in q[0]))-1;x1=int(max(a for a,b in q[0]))+2;y1=int(max(b for a,b in q[0]))+2
        m=Image.new('1',(max(1,x1-x0),max(1,y1-y0))); dm=ImageDraw.Draw(m); dm.polygon([(a-x0,b-y0) for a,b in q[0]],fill=1)
        for h in q[1:]: dm.polygon([(a-x0,b-y0) for a,b in h],fill=0)
        im.paste(c,(x0,y0),m)
    else: d.polygon(q[0],fill=c)
C=np.asarray(im); print({i:round(float((C==i).mean()),4) for i in range(13)})
np.save(SRC+'/cls.npy',C)
c4=C.ravel(); print('class',write(OUT+'/class4.bin',dict(c=(c4[0::2]|c4[1::2]<<4).astype(np.uint8)))) # two cells per byte
# heights: smooth surface-model noise, harder in towns
u=np.asarray(Image.fromarray(((C==3)|(C==5)).astype(np.float32)).resize((GN,GN),Image.BOX)); u=np.clip(gaussian_filter(u,4)*2.2,0,1)
f=np.asarray(Image.fromarray((C==2).astype(np.float32)).resize((GN,GN),Image.BOX)); 
h=gaussian_filter(H,1.3)*(1-u)+gaussian_filter(H,4.5)*u; h=gaussian_filter(h,.8)
w=np.asarray(Image.fromarray((C==6).astype(np.float32)).resize((GN,GN),Image.BOX)); m=minimum_filter(h,5); k=np.clip(gaussian_filter((w>.5).astype(float),1)*1.5,0,1); h=h*(1-k)+gaussian_filter(m,1)*k
q=np.rint((h-100)*50).astype(np.int32); assert q.min()>=0 and q.max()<65536
np.save(SRC+'/Hs.npy',q/50+100)
dd=np.diff(q,axis=1,prepend=0); dd[1:,0]=np.diff(q[:,0]); 
dd[:,1:]=np.diff(q,axis=1); print('height',write(OUT+'/height.bin',dict(d=dd.ravel().astype(np.int16) if np.abs(dd[:,1:]).max()<32768 else 1/0)))
im=Image.fromarray(np.clip(255*(sat/255.)**.8,0,255).astype(np.uint8)).resize((4096,4096),Image.LANCZOS)
im.save(OUT+'/sat.jpg',quality=84,subsampling=2); im.resize((2048,2048),Image.LANCZOS).save(OUT+'/sat_2k.jpg',quality=84,subsampling=2) # for phones
