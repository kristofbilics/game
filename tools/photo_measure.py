"""Wall colour and apparent height of buildings from Mapillary photos (plan.pkl) -> measure.jsonl, resumable.
Usage: photo_measure.py [seconds] [limit]. Needs a Mapillary client token: MAPILLARY_TOKEN, unless a proxy adds the header."""
import numpy as np, pickle, json, sys, os, threading, io, time, base64, urllib.request, concurrent.futures as cf
from PIL import Image, ImageDraw
import mapbox_vector_tile as mvt
from common import SRC
D=SRC+'/ph/'; UA={'User-Agent':'map-data-script/1.0'}; TK=os.environ.get('MAPILLARY_TOKEN')
def get(u,api=0):
    for t in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={**UA,**({'Authorization':'OAuth '+TK} if TK and api else {})}),timeout=30).read()
        except Exception as e: err=e; time.sleep(1.5*2**t)
    raise err
def proj(x,cam,RM,X,Z,Y,eye=1.5):
    p=np.stack([np.asarray(X,float)-cam[0],-(np.asarray(Z,float)-cam[1]),np.asarray(Y,float)-eye],-1)@RM.T; f,k1,k2=(x['camera_parameters']+[0,0])[:3]; z=np.maximum(p[...,2],.05)
    if x['camera_type']=='fisheye':
        l=np.hypot(p[...,0],p[...,1]); t=np.arctan2(l,p[...,2]); r=t*(1+t*t*(k1+t*t*k2)); u=r*p[...,0]/np.maximum(l,1e-6); v=r*p[...,1]/np.maximum(l,1e-6)
    else:
        u,v=p[...,0]/z,p[...,1]/z; r=u*u+v*v; q=1+r*(k1+r*k2); u,v=u*q,v*q
    m=max(x['width'],x['height']); return (f*u*m+x['width']/2)/x['width'],(f*v*m+x['height']/2)/x['height'],p[...,2]
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
# COCO panoptic ids for photos Mapillary has not labelled: buildings, walls, windows, doors, roofs / sky / road
COCO={**dict.fromkeys((197,128,171,175,176,177,199,180,181,151,112,166),1),187:2,149:3}; NET=None; LOCK=threading.Lock()   # one inference at a time per process: they need about 1 GB each
def segment(im):
    with LOCK: return _segment(im)
def _segment(im):
    global NET
    if NET is None:
        import onnxruntime as ort
        o=ort.SessionOptions(); o.intra_op_num_threads=1; o.log_severity_level=3; o.enable_cpu_mem_arena=False; NET=ort.InferenceSession(D+'det/model.onnx',o,providers=['CPUExecutionProvider'])
    w,h=im.size; W=512; H=round(h*W/w/32)*32; x=(np.asarray(im.resize((W,H)),np.float32)/255-[.485,.456,.406])/[.229,.224,.225]
    r=NET.run(None,{'pixel_values':x.transpose(2,0,1)[None].astype(np.float32),'pixel_mask':np.ones((1,64,64),np.int64)}); lg,m=r[0][0],r[-1][0]
    p=np.exp(lg-lg.max(-1,keepdims=True)); p/=p.sum(-1,keepdims=True); c=p[:,:-1].argmax(-1); sc=p[:,:-1].max(-1); g=np.flatnonzero(sc>.4)
    if not len(g): return np.zeros((h,w),np.uint8)
    q=1/(1+np.exp(-np.clip(m[g],-30,30)))*sc[g][:,None,None]; a=q.argmax(0); L=np.array([COCO.get(int(k),9) for k in c[g]],np.uint8)[a]; L[q.max(0)<.25]=0
    return np.asarray(Image.fromarray(L).resize((w,h),0))
KIND={'construction--structure--building':1,'nature--sky':2,'construction--flat--road':3}
def load_photo(x):
    d=json.loads(get(f"https://graph.mapillary.com/{x['id']}?fields=thumb_1024_url,detections.limit(1000){{value,geometry}}",1)); im=Image.open(io.BytesIO(get(d['thumb_1024_url']))).convert('RGB')
    w,h=im.size; M=Image.new('L',(w,h),0); dr=ImageDraw.Draw(M); S=[]
    for q in (d.get('detections') or {}).get('data',[]):
        for ly in mvt.decode(base64.b64decode(q['geometry']),default_options={'y_coord_down':True}).values():
            for f in ly['features']:
                g=f['geometry']; P=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']] if g['type']=='Polygon' else []
                for r in P: S.append((q['value'],[[(a*w/ly['extent'],b*h/ly['extent']) for a,b in k] for k in r]))
    if not any(v=='construction--structure--building' for v,_ in S): return np.asarray(im,np.float32)/255,segment(im)
    # masks overlap at holes: big areas first, small objects (cars, poles, trees) over them
    ar=lambda r:abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(r[0],r[0][1:]+r[0][:1])))
    for v,r in sorted(S,key=lambda s:-ar(s[1])):
        if v.startswith('void--unlabeled') or len(r[0])<3: continue
        dr.polygon(r[0],fill=KIND.get(v,9))
    return np.asarray(im,np.float32)/255,np.asarray(M)
def measure(x,cam,RM,walls):
    I,M=load_photo(x); h,w=M.shape; L=lin(I); road=L[M==3]; road=road[(road.max(1)<.95)&(road.max(1)>.01)]; rd=np.median(road,0).tolist() if len(road)>400 else None; sky=L[M==2]; sk=np.median(sky,0).tolist() if len(sky)>400 else None; out=[]
    for c in walls:
        i,x0,z0,x1,z1,dist=c[1],*c[3:8]; u=np.linspace(.12,.88,24); X,Z=x0+(x1-x0)*u,z0+(z1-z0)*u
        def at(Y):
            a,b,z=proj(x,cam,RM,np.broadcast_to(X,Y.shape),np.broadcast_to(Z,Y.shape),Y); px,py=(a*w).astype(int),(b*h).astype(int); ok=(z>.5)&(px>=0)&(py>=0)&(px<w)&(py<h); return np.clip(px,0,w-1),np.clip(py,0,h-1),ok
        ys=np.arange(.75,60,.25); px,py,ok=at(ys[:,None]*np.ones(24)); K=np.where(ok,M[py,px],0); low=ys<4.2; q=K[low]; ins=ok[low].mean()
        bf=(q==1).mean() if ins>.4 else 0; tops=[]
        for k in range(24):
            v=K[:,k]; b=np.flatnonzero(v==1)
            if len(b)<4: continue
            t=b[0]
            while t<len(v)-1 and (v[t]==1 or (v[t:t+4]==1).any()): t+=1
            if v[t]==2: tops.append(ys[t])          # building directly against sky: real top edge
        sel=(K==1)&(ys[:,None]>.9); C=[]
        for a in np.arange(.75,16,1.):               # colour profile by height on the wall plane
            r=sel&(ys[:,None]>=a)&(ys[:,None]<a+1); s=L[py[r],px[r]]
            if len(s)<10: C.append(None); continue
            y=s@[.21,.72,.07]; g=s[(y>=np.quantile(y,.5))&(y<=np.quantile(y,.92))]; C.append([round(float(t),4) for t in np.median(g,0)])
        px2=int(abs(at(np.array([[2.]*24]))[0][0][-1]-at(np.array([[2.]*24]))[0][0][0]))
        out.append(dict(i=int(i),d=round(float(dist),1),bf=round(float(bf),2),top=round(float(np.median(tops)),2) if len(tops)>=6 else None,nt=len(tops),px=px2,C=C))
    return dict(id=x['id'],t=x['captured_at'],road=rd,sky=sk,w=out)
def job(a):
    try: return measure(*a)
    except Exception as e: return dict(id=a[0]['id'],err=repr(e)[:120])
def batch(js):
    with cf.ThreadPoolExecutor(4) as t: return list(t.map(job,js))
if __name__=='__main__':
    lim=float(sys.argv[1]) if len(sys.argv)>1 else 1e9; n=int(sys.argv[2]) if len(sys.argv)>2 else 10**9; fn=D+'measure.jsonl'; done=set()
    if os.path.exists(fn): done={r['id'] for r in map(json.loads,open(fn)) if 'err' not in r}
    J=[p for p in pickle.load(open(D+'plan.pkl','rb')) if p[0]['id'] not in done][:n]; t0=time.time(); k=e=0; print('to do',len(J),flush=True)
    with cf.ProcessPoolExecutor(int(os.environ.get('JOBS',4))) as ex, open(fn,'a') as f:
        for r in ex.map(batch,[J[a:a+24] for a in range(0,len(J),24)]):
            for q in r: k+=1; e+='err' in q; f.write(json.dumps(q)+'\n')
            f.flush()
            if (k//24)%20==0: print(k,'errors',e,'%.0fs'%(time.time()-t0),flush=True)
            if time.time()-t0>lim: ex.shutdown(False,cancel_futures=True); break
    print('done',k,'errors',e,'%.0fs'%(time.time()-t0))
