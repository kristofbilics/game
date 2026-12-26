"""Joins the 4 km packs in public/data/t into 16 km regional files in public/data/g, then removes t.
Region file: u32 header length, JSON {"px_pz":[offset,length]}, then the gzip packs back to back."""
import collections,glob,json,os,shutil,struct
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/data/');os.makedirs(D+'g',exist_ok=True)
G=collections.defaultdict(list)
for f in sorted(glob.glob(D+'t/*.bin')):
    k=os.path.basename(f)[:-4];x,z=map(int,k.split('_'));G[f'{x//4}_{z//4}'].append((k,open(f,'rb').read()))
for g,L in G.items():
    h={};o=0
    for k,b in L:h[k]=[o,len(b)];o+=len(b)
    h=json.dumps(h,separators=(',',':')).encode();open(D+f'g/{g}.bin','wb').write(struct.pack('<I',len(h))+h+b''.join(b for _,b in L))
n=0
for g in G:
    b=open(D+f'g/{g}.bin','rb').read();m=struct.unpack('<I',b[:4])[0]
    for k,(o,l) in json.loads(b[4:4+m]).items():assert b[4+m+o:4+m+o+l]==open(D+f't/{k}.bin','rb').read();n+=1
print(len(G),'regions',n,'packs verified')
if n:shutil.rmtree(D+'t')
