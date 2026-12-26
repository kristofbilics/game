import sys,math,time,io,urllib3,os,urllib.parse
import xml.etree.ElementTree as ET
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
R="release/2026-12-16.0"; B="https://overturemaps-us-west-2.s3.amazonaws.com/"
LAT,LON=47.2307,16.6218
dy=31.5/111.19; dx=31.5/(111.32*math.cos(math.radians(LAT)))
x0,x1,y0,y1=LON-dx,LON+dx,LAT-dy,LAT+dy
H=urllib3.ProxyManager(os.environ['HTTPS_PROXY'],ca_certs='/root/.ccr/ca-bundle.crt',maxsize=48,retries=urllib3.Retry(8,backoff_factor=.5,status_forcelist=[500,502,503,504]))
def ls(p):
    out=[];tok=None;n="{http://s3.amazonaws.com/doc/2006-03-01/}"
    while 1:
        u=B+"?list-type=2&prefix="+urllib.parse.quote(p)+(("&continuation-token="+urllib.parse.quote(tok,safe='')) if tok else "")
        r=ET.fromstring(H.request('GET',u).data)
        out+=[(c.find(n+"Key").text,int(c.find(n+"Size").text)) for c in r.iter(n+"Contents")]
        t=r.find(n+"NextContinuationToken")
        if t is None: return out
        tok=t.text
class F(io.RawIOBase):
    def __init__(s,k,z): s.k,s.z,s.p=k,z,0; s.tail=None
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.p
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.z+o; return s.p
    def read(s,n=-1):
        if n<0: n=s.z-s.p
        if n==0: return b''
        T=min(s.z,2_000_000)
        if s.p>=s.z-T:
            if s.tail is None: s.tail=H.request('GET',B+s.k,headers={'Range':f'bytes={s.z-T}-{s.z-1}'}).data
            q=s.p-(s.z-T); d=s.tail[q:q+n]
        else: d=H.request('GET',B+s.k,headers={'Range':f'bytes={s.p}-{s.p+n-1}'}).data
        s.p+=len(d); return d
def one(a):
    k,z=a; f=pq.ParquetFile(F(k,z),pre_buffer=False); m=f.metadata; idx={}
    rg0=m.row_group(0)
    for i in range(rg0.num_columns): idx[rg0.column(i).path_in_schema]=i
    out=[]
    for g in range(m.num_row_groups):
        rg=m.row_group(g); s=lambda c:rg.column(idx['bbox.'+c]).statistics
        if s('xmin').min<x1 and s('xmax').max>x0 and s('ymin').min<y1 and s('ymax').max>y0:
            t=f.read_row_group(g); b=t['bbox'].combine_chunks()
            c=lambda n: pc.struct_field(b,n)
            t=t.filter(pc.and_(pc.and_(pc.less(c('xmin'),x1),pc.greater(c('xmax'),x0)),pc.and_(pc.less(c('ymin'),y1),pc.greater(c('ymax'),y0))))
            if len(t): out.append(t)
    return out
for a in sys.argv[1:]:
    th,ty=a.split('/'); t=time.time(); fs=[x for x in ls(f"{R}/theme={th}/type={ty}/") if x[0].endswith('.parquet')]
    print(ty,len(fs),sum(x[1] for x in fs)/1e9,flush=True)
    with ThreadPoolExecutor(24) as ex: r=[y for x in ex.map(one,fs) for y in x]
    T=pa.concat_tables(r,promote_options='permissive'); pq.write_table(T,f'ov/{ty}.parquet'); print(ty,len(T),round(time.time()-t),flush=True)
