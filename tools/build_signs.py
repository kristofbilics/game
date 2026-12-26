"""Road signs, signals, crossings and direction boards -> signs.json.

Positions come from the map data (Overture/OSM infrastructure points, speed limits, one-way rules,
turn bans, destination boards). Optional extra: $MAP_SRC/osm_signs.json, an Overpass "out body" reply
with traffic_sign nodes. Where a side road joins a through road and nothing is mapped, a give-way sign
is inferred; inferred entries carry a trailing 1.

signs: [kind, x, z, heading the sign faces towards traffic (radians, travel direction), text, inferred]
marks: [kind, edge, s, dir]            zebra(1) / stop line(2) / give-way line(3)
ctl:   [edge, dir, s, kind, group, phase]   s is measured along travel; kind 1 signal 2 stop 3 give way
rings: roundabout edges;  boards: [x, z, heading, lines]
"""
import collections, gzip, json, math, os
import numpy as np, shapely, shapely.ops
from shapely import wkb
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree
from common import *

b=gzip.decompress(open(OUT+'/roads.bin','rb').read()); n=int.from_bytes(b[:4],'little'); h=json.loads(b[4:4+n])
A={k:np.frombuffer(b,{'I':'i','U':'u','F':'f'}[t[0]]+str(int(''.join(filter(str.isdigit,t)))//8),l,4+n+o) for k,(t,o,l) in h['a'].items()}
NE=len(A['a']); off=A['off']; cls=A['cls']; fl=A['flags']; wid=A['wid']/10; a_,b_=A['a'].tolist(),A['b'].tolist()
pts=[]; urb=[]
for e in range(NE):
    o,q=off[e],off[e+1]
    pts.append(np.c_[A['sx'][e]+np.cumsum(A['dx'][o:q].astype(int)),A['sz'][e]+np.cumsum(A['dz'][o:q].astype(int))]/10); urb.append(bool((A['lift'][o:q]>>7).mean()>.5))
S=[np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))] for p in pts]; LEN=[float(s[-1]) for s in S]
adj=collections.defaultdict(list)
for e in range(NE):
    if cls[e]<=7: adj[a_[e]].append(e); adj[b_[e]].append(e)
DR=[e for e in range(NE) if cls[e]<=7 and LEN[e]>.5]; T=STRtree([LineString(pts[e]) for e in DR])
def at(e,s):
    s=min(max(s,0),LEN[e]); return np.array([np.interp(s,S[e],pts[e][:,0]),np.interp(s,S[e],pts[e][:,1])])
def tan(e,s,d=1):
    v=at(e,s+1.5)-at(e,s-1.5); v=v/(np.hypot(*v) or 1); return v*d
def pos(e,s,d): return s if d>0 else LEN[e]-s            # along-travel <-> edge coordinate (own inverse)
def snap(x,z,m=6,f=None):
    p=Point(x,z); best=None
    for i in T.query(p,predicate='dwithin',distance=m):
        e=DR[i]
        if f and not f(e): continue
        g=T.geometries[i]; q=(round(g.distance(p),2),cls[e],e)
        if best is None or q<best[0]: best=(q,e,g.project(p))
    return best and (best[1],float(best[2]))
real=lambda n:[e for e in adj[n] if cls[e]<=6 and not fl[e]&16]
def end(e,d): return b_[e] if d>0 else a_[e]
def out(n,e): return 1 if a_[e]==n else -1
def cango(e,d): return d>0 or not fl[e]&1
def hw(e): return wid[e]/2
def ahead(e,d,s,lim):
    """walk with traffic from s (along travel) to the next real junction: (node, distance, last edge, dir)"""
    D=LEN[e]-s
    while D<=lim:
        n=end(e,d); r=real(n)
        if len(set(r)|{e})>=3: return n,D,e,d
        nx=[q for q in adj[n] if q!=e and cls[q]<=7]
        if len(nx)!=1 or not cango(nx[0],out(n,nx[0])): return None
        d=out(n,nx[0]); e=nx[0]; D+=LEN[e]
    return None

# roundabouts: the source drops their implied one-way rule, so find them as near-circular loops drawn
# counter-clockwise (OSM draws them in travel direction), and write the rule back into roads.bin
ring={}; rings=[]; done=set()
for e0 in DR:
    if cls[e0]>6 or e0 in done: continue
    e,L,P=e0,0,[]
    while len(P)<30:
        P.append(e); L+=LEN[e]
        if L>330: break
        t=tan(e,max(LEN[e]-1,0)); best=None
        for q in adj[b_[e]]:
            if q==e: continue
            k=out(b_[e],q); v=tan(q,pos(q,min(1,LEN[q]),k),k); an=math.atan2(t[0]*v[1]-t[1]*v[0],t@v)
            if best is None or an<best[0]: best=(an,q,k)          # keep hardest left
        if not best or best[2]<0 or cls[best[1]]>6: break
        e=best[1]
        if e==e0:
            c=np.concatenate([pts[q][:-1] for q in P]); ar=np.sum(c[:,0]*np.roll(c[:,1],-1)-np.roll(c[:,0],-1)*c[:,1])/2
            if 4*math.pi*abs(ar)/L**2>.88 and L>18 and sum(len(real(a_[q]))>=3 for q in P)>=2 and (all(fl[q]&1 for q in P) or not any(fl[q]&1 for q in P)):
                for q in P: ring[q]=len(rings)
                rings.append((P,c.mean(0),L/2/math.pi)); done.update(P)
            break
fl=fl.copy()
if any(not fl[q]&1 for q in ring):
    for q in ring: fl[q]|=1
    A['flags']=fl; write(OUT+'/roads.bin',A,h['m']); print('roads.bin updated')
print('roundabouts',len(rings),sorted(round(r[2]) for r in rings))

signs=[]; marks=[]; ctl=[]; grid=collections.defaultdict(list)
def place(kind,e,s,d,text='',inf=0,left=False,gap=0):
    """s along travel; the post stands just off the right-hand kerb, clear of other roads and signs"""
    for ds in (0,-3,-6,3,-10):
        q=pos(e,min(max(s+ds,.1),LEN[e]-.1),d); t=tan(e,q,d); nr=np.array([-t[1],t[0]])*(-1 if left else 1)
        for o in (1.1,2.2,3.2):
            p=at(e,q)+nr*(hw(e)+o)
            if any(T.geometries[i].distance(Point(p))<hw(DR[i])+.5 for i in T.query(Point(p),predicate='dwithin',distance=9)): continue
            near=[g for i in(-1,0,1) for j in(-1,0,1) for g in grid[int(p[0]//20)+i,int(p[1]//20)+j]]
            if any(math.hypot(g[1]-p[0],g[2]-p[1])<(18 if g[0]==kind and g[4]==text and math.cos(g[3]-math.atan2(*t))>.5 else 1.0) for g in near):
                if any(g[0]==kind and g[4]==text and math.hypot(g[1]-p[0],g[2]-p[1])<18 and math.cos(g[3]-math.atan2(*t))>.5 for g in near): return False
                continue
            g=[kind,round(float(p[0]),1),round(float(p[1]),1),round(math.atan2(*t),2),text]+([1] if inf else [])
            signs.append(g); grid[int(p[0]//20),int(p[1]//20)].append(g); return True
    return False

inf=load('infrastructure'); C=collections.Counter(); SG=[]; CX=[]; yielded={}
def tags(x): return dict(x['source_tags'] or [])
def sides(e,s,tg):
    d=tg.get('direction') or tg.get('traffic_signals:direction') or ''
    if fl[e]&1: return [1]
    if d=='forward': return [1]
    if d=='backward': return [-1]
    if d=='both': return [1,-1]
    if d.isdigit():                     # compass bearing the sign faces
        t=tan(e,s); br=math.degrees(math.atan2(t[0],-t[1]))%360; return [1 if math.cos(math.radians(br-int(d)))<0 else -1]
    f=[ahead(e,k,pos(e,s,k),60) for k in(1,-1)]
    if f[0] or f[1]: return [1 if not f[1] or f[0] and f[0][1]<=f[1][1] else -1]
    return []
for x in inf:
    k=x['class']
    if k not in('traffic_signals','stop','give_way','crossing') or x['geometry'][1]!=1: continue
    g=wkb.loads(x['geometry']); px,pz=map(float,xz(g.x,g.y)); tg=tags(x); q=snap(px,pz)
    if not q: C[k+' off-road']+=1; continue
    e,s=q; C[k]+=1
    if k=='traffic_signals' or k=='crossing' and (tg.get('crossing')=='traffic_signals' or tg.get('crossing:signals')=='yes'): SG.append((e,s,tg,k))
    if k=='crossing':
        if tg.get('crossing')!='unmarked' and tg.get('crossing:markings')!='no': CX.append((e,s,tg))
        continue
    if k in('stop','give_way'):
        near=min(s,LEN[e]-s)
        n=a_[e] if s<LEN[e]/2 else b_[e]
        if near<1.5 and len(real(n))>=3: C[k+' at node']+=1; continue     # node on the junction itself: approach unknown
        for d in sides(e,s,tg):
            st=pos(e,s,d); j=ahead(e,d,st,45); kk=2 if k=='stop' else 3
            if j: yielded[(j[0],j[2])]=1
            ctl.append([e,d,round(max(0,st-.5),1),kk,-1,0]); place('stop' if kk==2 else 'give',e,st-1,d)
            marks.append([kk,e,round(pos(e,max(.3,st),d),1),d])

# signals: cluster the mapped points into junctions, control every approach
grp=[]
for e,s,tg,k in sorted(SG,key=lambda t:t[3]!='traffic_signals'):
    p=at(e,s)
    for g in grp:
        if min(np.hypot(*(p-q[4])) for q in g)<38 and np.hypot(*(p-np.mean([q[4] for q in g],0)))<48: g.append((e,s,tg,k,p)); break
    else: grp.append([(e,s,tg,k,p)])
def juncs(g):
    r=set()
    for e,s,tg,k,p in g:
        n=a_[e] if s<LEN[e]/2 else b_[e]
        if min(s,LEN[e]-s)<2.5 and len(real(n))>=3: r.add(n); continue
        for d in(sides(e,s,tg) if k=='traffic_signals' else(1,-1)):
            if cango(e,d) and(j:=ahead(e,d,pos(e,s,d),32)): r.add(j[0])
    return r
m=[]                                                         # clusters that share a junction are one set of lights
for g in grp:
    J=juncs(g); hit=[q for q in m if q[1]&J]
    for q in hit: g=q[0]+g; J|=q[1]; m.remove(q)
    m.append((g,J))
grp=[q[0] for q in m]
ng=0
for g in grp:
    ap={}; J=set(); ped=[]
    for e,s,tg,k,p in g:
        n=a_[e] if s<LEN[e]/2 else b_[e]
        if min(s,LEN[e]-s)<2.5 and len(real(n))>=3: J.add(n); continue
        fs=[(d,ahead(e,d,pos(e,s,d),32)) for d in(1,-1) if cango(e,d)]
        hit=[(d,j) for d,j in fs if j]
        if hit and k=='traffic_signals':
            for d in sides(e,s,tg):
                j=dict(fs).get(d)
                if j: J.add(j[0]); ap[(e,d)]=pos(e,s,d)
        elif hit: J.add(min(hit,key=lambda t:t[1][1])[1][0])
        else: ped.append((e,s))
    if J:                                                    # every way in, except lanes inside the junction
        for n in list(J):
            for e in real(n):
                d=-out(n,e)
                if not cango(e,d): continue
                o=a_[e] if d>0 else b_[e]
                if o in J and LEN[e]<45: ap.pop((e,d),None); continue
                if (e,d) in ap or any(x_[0]!=e and end(*x_)==o and LEN[e]<32 for x_ in ap): continue
                w=max(hw(q) for q in real(n) if q!=e); ap[(e,d)]=max(LEN[e]-w-4.5,LEN[e]*.4)
        th=[math.atan2(*tan(e,pos(e,s,d),d)) for (e,d),s in ap.items()]
        if not th: continue
        main=min(ap,key=lambda k:(cls[k[0]],-wid[k[0]])); m=math.atan2(*tan(main[0],pos(main[0],ap[main],main[1]),main[1]))
        for ((e,d),s),t in zip(ap.items(),th):
            ph=0 if abs(math.cos(t-m))>.707 else 1; ctl.append([e,d,round(s,1),1,ng,ph])
            marks.append([2,e,round(pos(e,s,d),1),d]); C['signal approach']+=1
        ng+=1
    elif ped:                                                # stand-alone pedestrian lights
        e,s=ped[0]
        for d in(1,-1):
            if cango(e,d): ctl.append([e,d,round(max(0,pos(e,s,d)-3),1),1,ng,2]); marks.append([2,e,round(pos(e,max(0,pos(e,s,d)-3),d),1),d]); C['ped signal']+=1
        ng+=1
u={}
for c in ctl:
    if c[3]==1: u.setdefault((c[0],c[1]),c)
sigE=set(u); ctl=[c for c in ctl if (c[0],c[1]) not in sigE]+list(u.values())      # lights overrule signs

seen=[]
for e,s,tg in CX:
    p=at(e,s); r=min(s,LEN[e]-s); n=a_[e] if s<LEN[e]/2 else b_[e]
    if r<2 and len(real(n))>=3 or any(np.hypot(*(p-q))<4 for q in seen[-400:]): continue
    seen.append(p); marks.append([1,e,round(s,1),1])
    if tg.get('crossing')=='traffic_signals' or tg.get('crossing:signals')=='yes': continue
    for d in(1,-1):
        if cango(e,d) and cls[e]<=6: place('cross',e,pos(e,s,d)-2.2,d)

# roundabout entries
for r,(P,c,rad) in enumerate(rings):
    for q in P:
        n=a_[q]
        for e in real(n):
            if e in ring: continue
            d=-out(n,e)
            if cango(e,d):
                s=LEN[e]-hw(q)-3; have=(n,e) in yielded or any(c_[0]==e and c_[1]==d for c_ in ctl)
                if not have: ctl.append([e,d,round(max(LEN[e]*.4,s),1),3,-1,0]); marks.append([3,e,round(pos(e,max(LEN[e]*.4,s),d),1),d])
                yielded[(n,e)]=1; place('round',e,max(LEN[e]*.3,s-1),d); place('give',e,max(LEN[e]*.3,s-1),d,inf=int(not have))

# side roads joining a through road (tertiary and up) without a mapped sign
pri=[]
for n in list(adj):
    r=sorted(set(real(n)),key=lambda e:cls[e])
    if len(r)<3 or cls[r[1]]>3 or any(e in ring for e in r): continue
    if any((e,-out(n,e)) in sigE for e in r): continue
    for e in r[2:]:
        d=-out(n,e)
        if not cango(e,d) or cls[e]<=max(cls[r[0]],cls[r[1]]) or fl[e]&32 and cls[e]<4 and fl[r[0]]&1: continue
        for m in r[:2]:
            if cango(m,-out(n,m)): pri.append((n,m,-out(n,m)))
        if (n,e) in yielded: continue
        s=LEN[e]-hw(r[0])-2.6
        if s<LEN[e]*.35: s=LEN[e]*.35
        ctl.append([e,d,round(s,1),3,-1,1]); yielded[(n,e)]=1
        if cls[e]<=5: marks.append([3,e,round(pos(e,s,d),1),d]); C['give inferred']+=bool(place('give',e,s-1,d,inf=1))
last=[]
for n,e,d in pri:                                           # priority-road diamonds, thinned out
    if not urb[e] or LEN[e]<25: continue
    p=at(e,pos(e,LEN[e]-18,d)); t=math.atan2(*tan(e,pos(e,LEN[e]-18,d),d))
    if any(np.hypot(*(p-q))<350 and math.cos(t-u)>.3 for q,u in last): continue
    last.append((p,t)); place('prio',e,LEN[e]-18,d,inf=1)

# speed limits that differ from what the road ahead already had
seg=load('segment'); rules=[]; rg=[]; segL={}; segE=collections.defaultdict(list)
for x in seg:
    if x['subtype']!='road': continue
    g=np.array(wkb.loads(x['geometry']).coords); P=np.c_[xz(g[:,0],g[:,1])]
    if np.hypot(*P[len(P)//2])>R+500: continue
    segL[x['id']]=(P,x)
    for r in x['speed_limits'] or []:
        w=r['when'] or {}
        if not r['max_speed'] or w.get('mode') or w.get('during') or w.get('vehicle') or w.get('using'): continue
        L=LineString(P); i,j=r['between'] if r['between'] is not None and len(r['between']) else (0,1)
        rules.append((r['max_speed']['value'],w.get('heading'),x['class'])); rg.append(shapely.ops.substring(L,i*L.length,j*L.length))
RT=STRtree(rg)
def lim(e,d):
    p=Point(at(e,LEN[e]/2)); t=tan(e,LEN[e]/2,d); best=0
    for i in RT.query(p,predicate='dwithin',distance=1.5):
        v,hd,_=rules[i]; L=rg[i]
        if L.length<1: continue
        s=L.project(p); u=np.array(L.interpolate(s+1).coords[0])-np.array(L.interpolate(max(0,s-1)).coords[0]); c=u@t/(np.hypot(*u) or 1)
        if abs(c)<.9 or hd=='forward' and c<0 or hd=='backward' and c>0: continue
        best=v
    return best
LM={}
def L_(e,d):
    if (e,d) not in LM: LM[e,d]=lim(e,d)
    return LM[e,d]
dflt=lambda e:50 if urb[e] else 130 if cls[e]==0 and fl[e]&1 else 90
for e in DR:
    if cls[e]>5 or e in ring or LEN[e]<8: continue
    for d in(1,-1):
        if not cango(e,d): continue
        v=L_(e,d)
        if not v: continue
        n=a_[e] if d>0 else b_[e]; t=tan(e,pos(e,min(4,LEN[e]/2),d),d); pv=None
        for q in adj[n]:
            if q==e or cls[q]>6: continue
            k=-out(n,q)
            if cango(q,k) and tan(q,pos(q,max(LEN[q]-3,0),k),k)@t>.75: pv=L_(q,k) or dflt(q); break
        if pv is None: pv=dflt(e) if len(real(n))>=3 else v
        if v!=pv and v!=dflt(e): C['speed']+=bool(place('sp',e,min(9,LEN[e]*.6),d,str(v)))

# one-way streets and their far ends
def arm(e):
    """one of the two short lanes that lead a two-way street round a traffic island at its junction"""
    if LEN[e]>60: return False
    for n in(a_[e],b_[e]):
        if not any(not fl[q]&1 for q in real(n) if q!=e): continue
        for q in real(n):
            if q==e or not fl[q]&1 or LEN[q]>60 or out(n,q)==out(n,e): continue
            u,v=end(e,out(n,e)),end(q,out(n,q))
            if u!=v and np.hypot(*(at(e,LEN[e] if out(n,e)>0 else 0)-at(q,LEN[q] if out(n,q)>0 else 0)))<60: return True
    return False
for e in DR:
    if not fl[e]&1 or fl[e]&(16|32) or not 3<=cls[e]<=6 or e in ring or LEN[e]<14: continue
    if arm(e): C['island arm']+=1; continue
    for n,d in((a_[e],1),(b_[e],-1)):
        r=[q for q in real(n) if q!=e]
        if not r: continue
        t=tan(e,pos(e,2,d),d)
        cont=any(fl[q]&1 and tan(q,2 if a_[q]==n else LEN[q]-2)@(t*d)>.6 for q in r)
        if cont: continue
        if d>0: place('one',e,5,1)
        else: C['noentry']+=bool(place('no',e,4,-1)); place('no',e,4,-1,left=True)

# turn bans
def seg_at(sid,cid):
    P,x=segL[sid]; L=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    for c in x['connectors']:
        if c['connector_id']==cid: return P,L,c['at']*L[-1]
for sid,(P,x) in segL.items():
    for r in x['prohibited_transitions'] or []:
        w=r['when'] or {}
        if w.get('mode') is not None and len(w['mode']) or w.get('vehicle') or w.get('during') or w.get('using'): continue
        q=r['sequence'][0]; z=seg_at(sid,q['connector_id']); tid=r['sequence'][-1]['segment_id']
        if not z or tid not in segL: continue
        y=seg_at(tid,r['sequence'][-1]['connector_id'])
        if not y: continue
        ip=lambda P,L,s:np.array([np.interp(s,L,P[:,0]),np.interp(s,L,P[:,1])])
        k=1 if w.get('heading')!='backward' else -1; c=ip(*z); u=c-ip(z[0],z[1],z[2]-6*k); k2=1 if r['final_heading']!='backward' else -1; v=ip(y[0],y[1],y[2]+6*k2)-ip(*y)
        if any(math.hypot(c[0]-X,c[1]-Z)<40 for X,Z in SIMPLE): continue
        if np.hypot(*u)<1 or np.hypot(*v)<1: continue
        a=math.degrees(math.atan2(u[0]*v[1]-u[1]*v[0],u@v)); kind='nr' if 45<a<150 else 'nl' if -150<a<-45 else None
        if not kind: continue
        bp=ip(z[0],z[1],z[2]-12*k); f=snap(*bp,3,lambda e:abs(tan(e,LEN[e]/2)@u)/np.hypot(*u)>.7)
        if not f or cls[f[0]]>5: continue
        e,s=f; d=1 if tan(e,s)@u>0 else -1
        if cango(e,d): C[kind]+=bool(place(kind,e,pos(e,s,d),d))

# direction boards
boards=[]; bd=collections.OrderedDict()
for sid,(P,x) in segL.items():
    for r in x['destinations'] or []:
        q=seg_at(sid,r['from_connector_id'])
        if not q or r['to_segment_id'] not in segL: continue
        lab=[l['value'] for l in r['labels'] or [] if l['type'] in('unknown','street') and l['value']]; ref=[l['value'] for l in r['labels'] or [] if l['type']=='route_ref' and l['value']]
        if not lab: continue
        k=-1 if (r['when'] or {}).get('heading')=='backward' else 1; y=seg_at(r['to_segment_id'],r['to_connector_id'])
        if not y: continue
        ip=lambda P,L,s:np.array([np.interp(s,L,P[:,0]),np.interp(s,L,P[:,1])]); k2=1 if r['final_heading']!='backward' else -1
        u=ip(*q)-ip(q[0],q[1],q[2]-8*k); v=ip(y[0],y[1],y[2]+8*k2)-ip(*y)
        if np.hypot(*u)<1 or np.hypot(*v)<1: continue
        a=math.degrees(math.atan2(u[0]*v[1]-u[1]*v[0],u@v)); ar='r' if a>28 else 'l' if a<-28 else 's'
        key=(sid,k,r['from_connector_id']); L=bd.setdefault(key,[q,k,u,[]])[3]; it=[ar,', '.join(dict.fromkeys(lab))[:30],' '.join(dict.fromkeys(ref))[:12],x['class']]
        if it not in L: L.append(it)
for q,k,u,L in bd.values():
    D=min(45,(q[2] if k>0 else q[1][-1]-q[2])*.8)
    if D<6: continue
    p=[np.interp(q[2]-D*k,q[1],q[0][:,i]) for i in(0,1)]; f=snap(*p,3)
    if not f: continue
    e,s=f; d=1 if tan(e,s)@u>0 else -1
    if not cango(e,d): continue
    t=tan(e,s,d); m=at(e,s)+np.array([-t[1],t[0]])*(hw(e)+2.6)
    if any(T.geometries[i].distance(Point(m))<hw(DR[i])+1.4 for i in T.query(Point(m),predicate='dwithin',distance=9)): continue
    if any(math.hypot(b[0]-m[0],b[1]-m[1])<25 and math.cos(b[2]-math.atan2(*t))>.5 for b in boards): continue
    hi=min((cls[e]),9); boards.append([round(float(m[0]),1),round(float(m[1]),1),round(math.atan2(*t),2),[l[:3] for l in sorted(L,key=lambda l:'lsr'.index(l[0]))[:5]],1 if cls[e]==0 else 0])

# optional: nodes tagged traffic_sign=* from OpenStreetMap itself
fn=SRC+'/osm_signs.json'
if os.path.exists(fn):
    HU={'hazard':'dng','stop':'stop','give_way':'give','overtaking':'nov','no_overtaking':'nov','no_entry':'no'}
    for x in json.load(open(fn))['elements']:
        if x['type']!='node': continue
        tg=x['tags']; v=tg.get('traffic_sign',''); px,pz=map(float,xz(x['lon'],x['lat'])); q=snap(px,pz,12)
        if not q: continue
        kind=None; txt=''
        if v in('maxspeed',) or tg.get('maxspeed','').isdigit() and v!='city_limit': kind,txt='sp',tg.get('maxspeed','')
        elif v in HU: kind=HU[v]
        if not kind or kind=='sp' and not txt.isdigit(): C['osm other '+v[:20]]+=1; continue
        e,s=q
        for d in sides(e,s,tg): C['osm '+kind]+=bool(place(kind,e,pos(e,s,d),d,txt))
print(dict(C)); print(collections.Counter(s[0] for s in signs)); print('ctl',collections.Counter(c[3] for c in ctl),'groups',ng,'marks',collections.Counter(m[0] for m in marks),'boards',len(boards))
# asphalt instead of an island: the triangle between the two curves and the main road
fill=[]
for X,Z in SIMPLE:
    J=min((n for e in DR for n in(a_[e],b_[e])),key=lambda n:np.hypot(*(at(adj[n][0],0 if a_[adj[n][0]]==n else LEN[adj[n][0]])-(X,Z)))); arms=[e for e in adj[J] if fl[e]&1 and LEN[e]<60]
    if len(arms)!=2: raise SystemExit('junction %s,%s has changed'%(X,Z))
    P=[pts[e] if a_[e]==J else pts[e][::-1] for e in arms]; u,v=[end(e,out(J,e)) for e in arms]; m=[e for e in adj[u] if v in(a_[e],b_[e])]
    if not m: raise SystemExit('junction %s,%s has changed'%(X,Z))
    M=pts[m[0]] if a_[m[0]]==u else pts[m[0]][::-1]; fill.append(np.r_[P[0],M[1:],P[1][::-1][1:-1]].round(1).tolist())
json.dump(dict(fill=fill,signs=signs,marks=marks,ctl=ctl,rings=sorted(ring),boards=boards),open(OUT+'/signs.json','w'),ensure_ascii=False,separators=(',',':'),default=float)
print(os.path.getsize(OUT+'/signs.json')/1e3,'kB')
