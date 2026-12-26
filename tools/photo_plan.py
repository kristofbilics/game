"""Which Mapillary photos show which building walls: footprints + photo poses -> plan.pkl {photo: [(building, wall x0 z0 x1 z1, distance)]}."""
import numpy as np, pickle, json, shapely, math, collections, time
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from shapely.strtree import STRtree
from common import *
F=pickle.load(open(SRC+'/foot.pkl','rb')); P=shapely.from_wkb([f[0] for f in F]); L=[x for x in json.load(open(SRC+'/ph/mly2.json')) if x.get('computed_rotation') and x.get('camera_type') in('perspective','fisheye') and x.get('camera_parameters')]
g=np.array([x['computed_geometry']['coordinates'] for x in L]); cam=np.c_[xz(g[:,0],g[:,1])]; RM=Rotation.from_rotvec([x['computed_rotation'] for x in L]).as_matrix()
yr=np.array([time.gmtime(x['captured_at']/1000).tm_year for x in L]); f0=np.array([x['camera_parameters'][0] for x in L]); W=np.array([x['width'] for x in L]);H=np.array([x['height'] for x in L]); hw=W/np.maximum(W,H)/2
fwd=RM[:,2,:]; up=-RM[:,1,:]; print(len(L),'tilt of camera up vs world z: ',np.percentile(up[:,2],[5,50,95]))
good=up[:,2]>.8; seq=[x['sequence'] for x in L]; q=np.array([x.get('quality_score') or .5 for x in L])
T=cKDTree(cam); BT=STRtree(P); C=np.array([(f[1],f[2]) for f in F]); near=T.query_ball_point(C,60,return_length=True); idx=np.flatnonzero(near); print('buildings with a photo within 60 m',len(idx))
seen={}; t0=time.time(); cand=[]
for i in idx:
    if shapely.area(P[i])<30: continue
    c=np.array(P[i].exterior.coords); a=c[:-1]; b=c[1:]; e=b-a; l=np.hypot(e[:,0],e[:,1]); k=np.flatnonzero(l>3)
    if not len(k): continue
    m=(a[k]+b[k])/2; ar=np.sum(c[:-1,0]*c[1:,1]-c[1:,0]*c[:-1,1]); n=np.c_[e[k,1],-e[k,0]]/l[k,None]*(1 if ar>0 else -1)
    J=np.array(T.query_ball_point(C[i],55),int); J=J[good[J]]
    if not len(J): continue
    v=cam[J][:,None]-m[None]; d=np.hypot(v[...,0],v[...,1]); cosi=(v*n[None]).sum(-1)/np.maximum(d,.1)
    # wall mid point in camera coordinates (world: east, north, up)
    w=np.stack([-v[...,0],v[...,1],np.full(d.shape,.8)],-1); pc=np.einsum('jab,jkb->jka',RM[J],w); x=pc[...,0]/np.maximum(pc[...,2],.01)*f0[J][:,None]
    s=np.where((d>4)&(d<42)&(cosi>.16)&(pc[...,2]>1)&(np.abs(x)<hw[J][:,None]*.93),cosi*np.minimum(l[k],14)/np.maximum(d,9)*(.6+.4*q[J][:,None])*(1+.03*(yr[J][:,None]-2014)),0)
    o=np.argsort(-s,axis=None)[:160]; got=collections.Counter(); r=0
    for u in o:
        j,kk=np.unravel_index(u,s.shape)
        if s[j,kk]<=.015 or r>=4: break
        jj=J[j]
        if got[seq[jj]]>=2 or got[('j',jj)]: continue
        ray=shapely.LineString([cam[jj],m[kk]+(cam[jj]-m[kk])*(.6/d[j,kk])])
        if len(BT.query(ray,predicate='intersects')): continue
        got[seq[jj]]+=1; got[('j',jj)]+=1; r+=1; cand.append((s[j,kk],i,jj,*a[k][kk],*b[k][kk],d[j,kk]))
nb=len({c[1] for c in cand}); use=collections.defaultdict(list)
for c in cand: use[c[2]].append(c)
print('buildings visible',nb,'photos',len(use),'%.0fs'%(time.time()-t0))
# greedy: fewest photos so that every building keeps up to 3 views
need=collections.Counter(); take=[]
for c in cand: need[c[1]]=min(3,need[c[1]]+1)
import heapq
val=lambda j:sum(c[0]+.5 for c in use[j] if need[c[1]]>0)
hp=[(-val(j),j) for j in use]; heapq.heapify(hp)
while hp:
    v0,j=heapq.heappop(hp); v=val(j)
    if v<=0: continue
    if hp and v<-hp[0][0]-1e-9: heapq.heappush(hp,(-v,j)); continue
    take.append(j)
    for c in use[j]: need[c[1]]-=1
print('photos kept',len(take)); pickle.dump([(L[j],cam[j],RM[j],use[j]) for j in take],open(SRC+'/ph/plan.pkl','wb'))
towns=json.load(open(OUT+'/places.json'))['towns']; tt=[t for t in towns if t[1]<=2]; TT=cKDTree([(t[2],t[3]) for t in tt]); vis={c[1] for c in cand}; big=[i for i in range(len(F)) if shapely.area(P[i])>=50]
tot=collections.Counter(tt[k][0] for k in TT.query(C[big])[1]); sv=collections.Counter(tt[k][0] for k in TT.query(C[[i for i in big if i in vis]])[1]); print([(k,v,tot[k]) for k,v in sv.most_common(25)])
