import math,os,urllib.request,numpy as np,io
from PIL import Image
from pyproj import Transformer
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates,gaussian_filter
z=12;n=2**z
f=lambda lo,la:((lo+180)/360*n,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
a=f(16.17,47.535);b=f(17.07,46.925)
X0,Y0,X1,Y1=int(a[0]),int(a[1]),int(b[0]),int(b[1])
M=np.zeros(((Y1-Y0+1)*256,(X1-X0+1)*256),np.float32)
def g(t):
    p=f"dem/{t[0]}_{t[1]}.png"
    if not os.path.exists(p): open(p,'wb').write(urllib.request.urlopen(f"https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{t[0]}/{t[1]}.png").read())
    q=np.asarray(Image.open(p).convert('RGB')).astype(np.float32); M[(t[1]-Y0)*256:(t[1]-Y0+1)*256,(t[0]-X0)*256:(t[0]-X0+1)*256]=q[...,0]*256+q[...,1]+q[...,2]/256-32768
list(ThreadPoolExecutor(16).map(g,[(x,y) for x in range(X0,X1+1) for y in range(Y0,Y1+1)]))
T=Transformer.from_crs("+proj=tmerc +lat_0=47.2307 +lon_0=16.6218 +k=1 +ellps=WGS84 +units=m","EPSG:4326",always_xy=True)
N=2049; c=np.linspace(-32000,32000,N); E,S=np.meshgrid(c,c)
lo,la=T.transform(E,-S)
px=((lo+180)/360*n-X0)*256-.5; py=((1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2*n-Y0)*256-.5
H=map_coordinates(gaussian_filter(M,0.8),[py,px],order=1)
np.save('H.npy',H); print(H.min(),H.max(),H[1024,1024])
