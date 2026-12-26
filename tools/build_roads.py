"""Road + rail graph: splits segments at connectors, lifts bridges, writes roads.bin."""
import numpy as np, heapq, math, collections, pickle
import shapely, shapely.ops
from shapely import wkb
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree
from common import *
CLS={'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3,'unclassified':4,'residential':5,'living_street':6,'service':7,'unknown':7,'track':8,'pedestrian':9,'footway':10,'path':10,'cycleway':10,'steps':10,'bridleway':10,'rail':12}
WID=[8,7.5,7,6.4,5.6,5.6,5,4,3,5,1.8,0,3.2]; SPD=[110,90,90,80,60,50,20,30,30,10,5,0,0]
urb=[]
for x in load('land_use'):
    if x['class'] in('residential','retail','commercial','industrial','garages','school') and x['geometry'][1] in(3,6):
        for p in shapely.get_parts(wkb.loads(x['geometry'])):
            c=np.array(p.exterior.coords); a,b=xz(c[:,0],c[:,1]); urb.append(Polygon(np.c_[a,b]).buffer(12))
UT=STRtree(urb)
def urban(P):
    r=np.zeros(len(P),bool); q=UT.query(shapely.points(P),predicate='intersects'); r[q[0]]=True; return r
# lanes per direction from OpenStreetMap tags: (forward, backward, width tag, no markings)
import json,os
OSM={w['id']:w['tags'] for w in json.load(open(SRC+'/osm/ways.json'))['elements']} if os.path.exists(SRC+'/osm/ways.json') else {}
num=lambda v:int(v) if v and v.isdigit() else 0
def lanes(t):
    n,f,b=num(t.get('lanes')),num(t.get('lanes:forward')),num(t.get('lanes:backward')); one=t.get('oneway') in('yes','1','-1') or t.get('junction') in('roundabout','circular') or t['highway']=='motorway'
    try: w=float(t.get('width','0').replace('m','').replace(',','.'))
    except ValueError: w=0
    # turn pockets that only exist as painted arrows are part of the lane count already
    if one: f,b=n,0
    elif n==1: f,b=1,-1                      # one shared lane, both ways
    elif n:
        if not f and not b: f,b=(n//2,n//2) if n%2==0 else (n//2+1,n//2) if t.get('turn:lanes:forward') or not t.get('turn:lanes:backward') else (n//2,n//2+1)
        elif not b: b=max(1,n-f)
        elif not f: f=max(1,n-b)
    return min(f,3),min(b,3),w if 2.5<=w<=25 else 0,t.get('lane_markings')=='no'
LW=[3.5,3.25,3.15,3.0,2.8,2.8,2.6,2.6]
nodes={}; NX=[]
def node(cid,p):
    if cid not in nodes: nodes[cid]=len(NX); NX.append(p)
    return nodes[cid]
names={'':0}
def nm(s): return names.setdefault(s or '',len(names))
E=[]
for x in load('segment'):
    sub=x['subtype']; c='rail' if sub=='rail' else x['class']
    if sub=='water' or c not in CLS: continue
    fl=x['road_flags'] or []; rf=x['rail_flags'] or []
    vals={v for f in fl+rf for v in f['values']}
    if vals&{'is_abandoned','is_under_construction','is_disused'}: continue
    if sub=='rail' and x['class'] in('subway',): continue
    if x['subclass'] in('sidewalk','crosswalk','cycle_crossing'): continue
    cl=CLS[c]
    g=np.array(wkb.loads(x['geometry']).coords); X,Z=xz(g[:,0],g[:,1]); P=np.c_[X,Z]
    if len(P)<2: continue
    m=np.hypot(P[:,0],P[:,1])
    if m.min()>R: continue
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; L=d[-1]
    if L<0.5: continue
    # breakpoints: connectors
    cn=sorted((max(0,min(1,k['at'])),k['connector_id']) for k in x['connectors'])
    if not cn or cn[0][0]>1e-6: cn=[(0,x['id']+'s')]+cn
    if cn[-1][0]<1-1e-6: cn.append((1,x['id']+'e'))
    br=[]
    for f in fl+rf:
        if 'is_bridge' in f['values']: b=f['between'] or [0,1]; br.append((b[0]*L,b[1]*L))
    owr=[]; priv=0
    for a in x['access_restrictions'] or []:
        w=a['when'] or {}
        if a['access_type']=='denied' and w.get('heading')=='backward' and not w.get('mode'): owr.append((1,a.get('between') or (0,1)))
        if a['access_type']=='denied' and w.get('heading')=='forward' and not w.get('mode'): owr.append((2,a.get('between') or (0,1)))
        if a['access_type']=='denied' and not w.get('heading') and not w.get('mode'): priv=1
        if 'as_private' in (w.get('recognized') or []): priv=1
    sp=0
    for s in x['speed_limits'] or []:
        if s['max_speed'] and not s['when']: sp=s['max_speed']['value']
    link=x['subclass']=='link'
    def width(ow):
        w=5.5 if link else 10 if ow and cl==0 else 6.8 if ow and cl in(1,2,3) else 4.6 if ow and cl==5 else WID[cl]
        if x['subclass']=='driveway': w=3
        for q in x['width_rules'] or []:
            if 2.5<=q['value']<=20 and cl<9: w=q['value'] if q['value']>3 or cl>=7 else max(w,q['value'])
        return w
    src=[(q['between'] or [0,1],int(q['record_id'][1:].split('@')[0])) for q in (x['sources'] if x['sources'] is not None else []) if (q['record_id'] or '').startswith('w')] if cl<=6 else []
    surf={s['value'] for s in x['road_surface'] or []}
    pav=1 if cl<=7 else 0
    if surf&{'unpaved','gravel','dirt'} : pav=0
    if surf&{'paved'}: pav=1
    if surf&{'paving_stones'}: pav=2
    if cl==9 and not surf: pav=2
    name=(x['names'] or {}).get('primary') or ''; ref=''
    for r in x['routes'] or []:
        if r['ref'] and len(r['ref'])<8 and (not r['network'] or 'cycl' not in r['network'].lower()): ref=r['ref']; break
    def at(s): return np.array([np.interp(s,d,P[:,0]),np.interp(s,d,P[:,1])])
    for (f0,c0),(f1,c1) in zip(cn[:-1],cn[1:]):
        s0,s1=f0*L,f1*L
        if s1-s0<0.3: # merge nearly coincident connectors
            if c0!=c1 and c1 not in nodes: nodes[c1]=node(c0,at(s0))
            elif c0!=c1 and c0 not in nodes: nodes[c0]=node(c1,at(s1))
            elif nodes.get(c0)==nodes.get(c1): continue
        ss=[s0]+[s for s in d if s0+0.2<s<s1-0.2]+[s1]
        pts=np.array([at(s) for s in ss]); mid=pts[len(pts)//2]
        if np.hypot(*mid)>R: continue
        # a one-way rule often covers only part of a segment
        ow=next((k for k,(u,v_) in owr if u*L-.1<=(s0+s1)/2<=v_*L+.1),0)
        if not ow: ow=next(({'yes':1,'1':1,'-1':2}.get(OSM[i].get('oneway'),0) for (u,v_),i in src if i in OSM and u*L-.1<=(s0+s1)/2<=v_*L+.1),0)
        w=width(ow)
        if ow==2: pts=pts[::-1]; c0,c1=c1,c0
        bb=[]
        for a,b in br:
            a2,b2=max(a,s0)-s0,min(b,s1)-s0
            if b2-a2>0.5: bb.append((a2,b2) if ow!=2 else (s1-s0-b2,s1-s0-a2))
        t=next((OSM[i] for (u,v_),i in src if i in OSM and u*L-.1<=(s0+s1)/2<=v_*L+.1),None); lf_=lb_=nomark=0; w0=w
        if t:
            lf_,lb_,tw,nomark=lanes(t); n_=lf_+max(lb_,0); ring=t.get('junction') in('roundabout','circular')
            if ow==2: lf_,lb_=(lb_,lf_) if lb_>0 else (lf_,lb_)
            if lb_<0: w0=tw or max(3.5,min(w,4.2)); lf_=lb_=0; nomark=True
            elif n_: w0=tw if tw>=n_*2.5 else n_*LW[cl]+(2.6 if cl==0 and ow and not link else .6 if cl<4 else .2)+(1.2 if ring and n_==1 else .5 if ow and n_==1 else 0)
            elif tw: w0=tw
            if ring and not n_: w0=max(w0,5.5)
        E.append(dict(lf=lf_,lb=lb_,nomark=nomark,ring=bool(t and t.get('junction') in('roundabout','circular')),a=node(c0,pts[0]),b=node(c1,pts[-1]),p=pts,cl=cl,ow=int(ow>0),priv=priv,sp=sp or SPD[cl],w=w0,pav=pav,n=nm(name),r=nm(ref),br=bb,link=link))
print(len(E),'edges',len(NX),'nodes')
for e in E: e['p'][0]=NX[e['a']]; e['p'][-1]=NX[e['b']]
# corner smoothing
def smooth(p,cl):
    if len(p)<3 or cl>=10: return p
    o=[p[0]]
    for i in range(1,len(p)-1):
        u=p[i]-p[i-1]; v=p[i+1]-p[i]; lu,lv=np.hypot(*u),np.hypot(*v)
        if lu<.1 or lv<.1: continue
        an=abs(math.atan2(u[0]*v[1]-u[1]*v[0],u@v))
        if .07<an<1.5:
            t=min(lu*.33,lv*.33,14 if cl<5 else 7); A=p[i]-u/lu*t; B=p[i]+v/lv*t
            if an>.35:
                M=(A+2*p[i]+B)/4; o+= [A,(A*9+p[i]*6+B)/16,M,(A+p[i]*6+B*9)/16,B]
            else: o+=[A,(A+2*p[i]+B)/4,B]
        else: o.append(p[i])
    return np.array(o+[p[-1]])
def leng(p): return np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
for e in E:
    L0=leng(e['p'])[-1]; e['p']=smooth(e['p'],e['cl']); e['L']=leng(e['p'])[-1]; k=e['L']/L0 if L0 else 1; e['br']=[(a*k,b*k) for a,b in e['br']]
# dual carriageways: the two sides may not overlap, whatever the lane count says
ONE=[i for i,e in enumerate(E) if e['ow'] and e['cl']<=5 and e['L']>8]; OL=[LineString(E[i]['p']) for i in ONE]; OT=STRtree(OL); ns=0
for k,i in enumerate(ONE):
    e=E[i]; m=OL[k].interpolate(.5,normalized=True); u=np.subtract(*[np.array(OL[k].interpolate(min(1,max(0,.5+d)),normalized=True).coords[0]) for d in(.03,-.03)])
    for j in OT.query(m.buffer(12)):
        o=E[ONE[j]]
        if ONE[j]==i or {o['a'],o['b']}&{e['a'],e['b']} or o['ring'] or e['ring']: continue
        q=OL[j].project(m); d=OL[j].distance(m); v=np.subtract(np.array(OL[j].interpolate(q+1).coords[0]),np.array(OL[j].interpolate(max(0,q-1)).coords[0]))
        if q<2 or q>OL[j].length-2 or abs(u@v)<.95*np.hypot(*u)*np.hypot(*v): continue
        lim=d-.4; tot=(e['w']+o['w'])/2
        if tot>lim: k2=max(.62,lim/tot); e['w2']=min(e.get('w2',99),max(3.2,e['w']*k2)); ns+=1
for e in E: e['w']=min(e['w'],e.pop('w2',99))
print('carriageways narrowed',ns,'lanes known',sum(e['lf']>0 for e in E),collections.Counter((e['lf'],e['lb']) for e in E if e['lf']+e['lb']>2))
# narrow streets: where houses leave less room than the class width, the street is as wide as the gap (never below 78 %)
if os.path.exists(SRC+'/foot.pkl'):
    F=[q for q in pickle.load(open(SRC+'/foot.pkl','rb')) if q[3]!='carport']; FG=shapely.from_wkb([q[0] for q in F]); FT=STRtree(FG)
    I=[i for i,e in enumerate(E) if 1<=e['cl']<=7 and not e['br'] and e['L']>1]; Lg=np.array([LineString(E[i]['p']) for i in I]); q=FT.query(shapely.buffer(Lg,[E[i]['w']/2+.3 for i in I],cap_style='flat'),predicate='intersects'); gap={}
    for k,d in zip(q[0],shapely.distance(Lg[q[0]],FG[q[1]])):
        if d>.8: gap[k]=min(gap.get(k,99),d)
    for k,d in gap.items(): e=E[I[k]]; e['w']=max(e['w']*(.9 if e['lf']+e['lb']>1 else .78),min(e['w'],2*d-.5))
    print('streets narrowed to the houses',len(gap))
# bridge lifts
lines=[LineString(e['p']) for e in E]; T=STRtree(lines); H=6.2; nb=0
for i,e in enumerate(E):
    e['lift']=[]
    for a,b in e['br']:
        if e['cl']>=8 and e['cl']!=12: continue
        seg=shapely.ops.substring(lines[i],a,b); hit=False
        for j in T.query(seg,predicate='crosses'):
            o=E[j]
            if j==i or o['cl']==10 or o['br'] and o['cl']<=e['cl'] and o['cl']<4 or {o['a'],o['b']}&{e['a'],e['b']}: continue
            hit=True
        if hit: e['lift'].append((a,b)); nb+=1
print('overpasses',nb)
G=lambda e:.022 if e['cl']==12 else .042
adj=collections.defaultdict(list)
for i,e in enumerate(E): adj[e['a']].append((e['b'],e['L'],i)); adj[e['b']].append((e['a'],e['L'],i))
lift={}; pq_=[]
def push(n,h):
    if h>0 and h>lift.get(n,0): lift[n]=h; heapq.heappush(pq_,(-h,n))
for e in E:
    for a,b in e['lift']:
        push(e['a'],H-a*G(e)); push(e['b'],H-(e['L']-b)*G(e))
while pq_:
    h,n=heapq.heappop(pq_); h=-h
    if h<lift.get(n,0): continue
    for m,L,i in adj[n]: push(m,h-L*G(E[i]))
def prof(e,s):
    g=G(e); r=max(lift.get(e['a'],0)-s*g,lift.get(e['b'],0)-(e['L']-s)*g,0)
    for a,b in e['lift']: r=max(r,H-max(0,a-s,s-b)*g)
    t=min(1,r/H); return H*t*t*(3-2*t)
used=sorted({n for e in E for n in(e['a'],e['b'])}); rm={n:i for i,n in enumerate(used)}
off=[0]; dx=[]; dz=[]; lf=[]; sx=[];sz=[]
for e in E:
    p=e['p']; s=leng(p); lifted=lift.get(e['a'],0)>0 or lift.get(e['b'],0)>0 or e['lift']
    if lifted:
        n=np.unique(np.r_[s,np.arange(0,e['L'],8.0),[q for ab in e['lift'] for q in ab]]); n=n[np.r_[True,np.diff(n)>.4]]; n[-1]=e['L']
        p=np.c_[np.interp(n,s,p[:,0]),np.interp(n,s,p[:,1])]; s=n
        l=np.array([prof(e,v) for v in s])
    else: l=np.zeros(len(p))
    e['fp']=p; e['fl']=l
    q=np.rint(p*10).astype(np.int32); sx.append(q[0,0]); sz.append(q[0,1])
    D=np.diff(q,axis=0,prepend=q[:1])
    if np.abs(D).max()>32000: raise SystemExit('long hop %s'%np.abs(D).max())
    dx.append(D[:,0]); dz.append(D[:,1]); off.append(off[-1]+len(p))
    lf.append((np.minimum(127,np.rint(l*10)).astype(np.uint8))|(urban(p).astype(np.uint8)<<7))
f=lambda k,t:np.array([e[k] for e in E],t)
flags=np.array([e['ow']|(2 if e['lift'] else 0)|(4 if e['pav']==1 else 8 if e['pav']==2 else 0)|(16 if e['priv'] else 0)|(32 if e['link'] else 0)|(64 if e['nomark'] else 0) for e in E],np.uint8)
n=write(OUT+'/roads.bin',dict(a=np.array([rm[e['a']] for e in E],np.uint32),b=np.array([rm[e['b']] for e in E],np.uint32),off=np.array(off,np.uint32),sx=np.array(sx,np.int32),sz=np.array(sz,np.int32),
 name=f('n',np.uint16),ref=f('r',np.uint16),dx=np.concatenate(dx).astype(np.int16),dz=np.concatenate(dz).astype(np.int16),cls=f('cl',np.uint8),lan=np.array([e['lf']|max(0,e['lb'])<<4 for e in E],np.uint8),flags=flags,wid=(f('w',float)*10).astype(np.uint8),spd=f('sp',np.uint8),lift=np.concatenate(lf)),
 dict(names=list(names),nodes=len(used)))
print('roads.bin',n/1e6,'MB pts',off[-1],'names',len(names))
pickle.dump([(e['cl'],e['w'],e['fp'],e['pav'],e['n']) for e in E],open(SRC+'/roads.pkl','wb')); pickle.dump([e['fl'] for e in E],open(SRC+'/lifts.pkl','wb'))
