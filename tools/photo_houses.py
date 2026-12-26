"""measure.jsonl -> photo_houses.json: per building (Overture id + centroid) wall Lab, apparent top height at a distance, colour by height, number of photos.
Colours are divided by the square root of the road's colour in the same photo: of the strengths tried, that makes repeated photos of one house agree best; lightness is only partly trusted."""
import json, pickle, collections, numpy as np
from common import *
Y=np.array([.2126,.7152,.0722]); M=np.array([[.4124,.3576,.1805],Y,[.0193,.1192,.9505]])
def lab(l):
    x=np.maximum(np.asarray(l)@M.T/[.9505,1,1.089],1e-6); f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
if __name__=='__main__':
    F=pickle.load(open(SRC+'/foot.pkl','rb')); V=collections.defaultdict(list); np_=0
    for l in open(SRC+'/ph/measure.jsonl'):
        r=json.loads(l)
        if 'err' in r or not r['road']: continue
        rd=np.array(r['road']); y=rd@Y; k=y/rd
        if y<.025 or rd[2]>1.75*rd[0] or k.max()/k.min()>2.6: continue          # night or a strongly tinted windscreen
        np_+=1; g=k**.5*(.2/y)**.5; yr=r['t']/3.156e10+1970
        for w in r['w']:
            if w['bf']<.5 or w['px']<10: continue
            C=[None if c is None else lab(np.clip(np.array(c)*g,0,1.4)) for c in w['C']]; q=[c for c in C[1:3] if c is not None]
            if not q: continue
            wt=w['bf']*min(w['px'],120)**.5/max(w['d'],8)**.5*(1+.05*(yr-2014)); V[w['i']].append((np.mean(q,0),wt,w['d'],w['top'],C))
    out=[]
    def wmed(v,w): o=np.argsort(v); c=np.cumsum(np.asarray(w)[o]); return float(np.asarray(v)[o][np.searchsorted(c,c[-1]/2)])
    for i,L in V.items():
        A=np.array([q[0] for q in L]); w=[q[1] for q in L]; m=[wmed(A[:,k],w) for k in range(3)]
        if m[1]<-7 and abs(m[2])>4 : continue                # leaves, not plaster
        tp=[[q[2],q[3]] for q in L if q[3] is not None and q[2]>=6]; b=max(L,key=lambda q:q[1])
        out.append([F[i][4],round(F[i][1]),round(F[i][2]),len(L),[round(v,1) for v in m],tp,[None if c is None else [round(float(v)) for v in c] for c in b[4]]])
    json.dump(out,open(os.path.dirname(os.path.abspath(__file__))+'/photo_houses.json','w'),separators=(',',':')); print('photos used',np_,'buildings',len(out),'2+ photos',sum(o[3]>1 for o in out),'with height',sum(bool(o[5]) for o in out)); A=np.array([o[4] for o in out]); print('lab pct',np.percentile(A,[5,25,50,75,95],axis=0).round(0).tolist())
