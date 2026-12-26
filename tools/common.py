"""Shared helpers for the map-data build (see tools/README.md)."""
import json, gzip, os, numpy as np, pyarrow.parquet as pq
from pyproj import Transformer
SRC=os.environ.get('MAP_SRC','.')            # folder with ov/*.parquet, H.npy, sat.npy
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','data')
CRS="+proj=tmerc +lat_0=47.2307 +lon_0=16.6218 +k=1 +ellps=WGS84 +units=m"
_T=Transformer.from_crs("EPSG:4326",CRS,always_xy=True)
R=30600.0                                    # playable radius in metres
CELL=31.25; GN=2049; HALF=32000.0
def xz(lon,lat):
    e,n=_T.transform(np.asarray(lon),np.asarray(lat)); return e,-n   # x east, z south
def load(n): return pq.read_table(f'{SRC}/ov/{n}.parquet').to_pylist()
def write(path,arrays,meta=None):
    """Container: u32 header length, JSON header, then aligned little-endian arrays; all gzipped."""
    tn={'int8':'Int8Array','uint8':'Uint8Array','int16':'Int16Array','uint16':'Uint16Array','int32':'Int32Array','uint32':'Uint32Array','float32':'Float32Array'}
    h={'a':{},'m':meta or {}}; blobs=[]; off=0
    for k,v in arrays.items():
        v=np.asarray(v); b=v.tobytes(); h['a'][k]=[tn[v.dtype.name],off,int(v.size)]; b+=b'\0'*(-len(b)%4); blobs.append(b); off+=len(b)
    j=json.dumps(h,ensure_ascii=False,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
    os.makedirs(os.path.dirname(path),exist_ok=True)
    d=gzip.compress(len(j).to_bytes(4,'little')+j+b''.join(blobs),9,mtime=0); open(path,'wb').write(d); return len(d)
# side streets that reach the main road in two curves with plain asphalt between them, no island and no turn signs: the point where they split (x, z)
SIMPLE=[(-1392.4,-3659.7)]      # Szabadnép utca / Szent Imre herceg útja, Szombathely
