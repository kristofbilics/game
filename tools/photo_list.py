"""Lists every Mapillary photo in the area with its camera pose -> $MAP_SRC/ph/mly2.json. Token: MAPILLARY_TOKEN, unless a proxy adds the header."""
import json,math,time,urllib.request,urllib.parse,concurrent.futures as cf,os,collections
from common import SRC
TK=os.environ.get('MAPILLARY_TOKEN');D=SRC+'/ph/';os.makedirs(D,exist_ok=True);LAT,LON=47.2307,16.6218;KX=111320*math.cos(math.radians(LAT));KZ=111200
def q(b):
    u='https://graph.mapillary.com/images?'+urllib.parse.urlencode(dict(fields='id,captured_at,computed_geometry,computed_rotation,camera_type,camera_parameters,width,height,sequence,quality_score',bbox='%.5f,%.5f,%.5f,%.5f'%b,limit=2000))
    for t in range(4):
        try:return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'map-data-script/1.0',**({'Authorization':'OAuth '+TK} if TK else {})}),timeout=30))['data']
        except Exception as e:err=e;time.sleep(1.5*(t+1))
    return err
S=.03;todo=[]
for i in range(-14,14):
    for j in range(-10,10):
        b=(LON+i*S,LAT+j*S,LON+i*S+S,LAT+j*S+S);x=max(0,abs((i+.5)*S)*KX-1700);z=max(0,abs((j+.5)*S)*KZ-1700)
        if math.hypot(x,z)<30000:todo.append(b)
R={};bad=[];t0=time.time();n=0
with cf.ThreadPoolExecutor(8) as ex:
    while todo and time.time()-t0<95:
        nx=[]
        for b,r in zip(todo,ex.map(q,todo)):
            n+=1
            if not isinstance(r,list):bad.append((b,str(r)[:80]));continue
            if len(r)>=1900 and b[2]-b[0]>.002:
                mx,my=(b[0]+b[2])/2,(b[1]+b[3])/2;nx+=[(b[0],b[1],mx,my),(mx,b[1],b[2],my),(b[0],my,mx,b[3]),(mx,my,b[2],b[3])]
            else:
                for x in r:R[x['id']]=x
        todo=nx
json.dump(list(R.values()),open(D+'mly2.json','w'));print('requests',n,'left',len(todo),'bad',len(bad),bad[:2],'photos',len(R),'%.0fs'%(time.time()-t0))
