import os,numpy as np,rasterio
from rasterio.vrt import WarpedVRT
from rasterio.transform import from_origin
from rasterio.enums import Resampling
from PIL import Image
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_PROXY=os.environ['HTTPS_PROXY'],CURL_CA_BUNDLE='/root/.ccr/ca-bundle.crt')
B="/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/33/T/%s/2026/5/S2B_33T%s_20260526_0_L2A/TCI.tif"
crs="+proj=tmerc +lat_0=47.2307 +lon_0=16.6218 +k=1 +ellps=WGS84 +units=m"
N=6400
out=None
for t in ['XN','WN']:
    with rasterio.open(B%(t,t)) as s, WarpedVRT(s,crs=crs,transform=from_origin(-32000,32000,10,10),width=N,height=N,resampling=Resampling.cubic,nodata=0) as v: a=v.read()
    out=a if out is None else np.where(out.max(0)>0,out,a)
print((out.max(0)==0).mean()); np.save('sat.npy',out.transpose(1,2,0)); Image.fromarray(out.transpose(1,2,0)).resize((1000,1000)).save('sat.png')
Image.fromarray(out.transpose(1,2,0)[2950:3450,2950:3450]).resize((1000,1000)).save('satc.png')
