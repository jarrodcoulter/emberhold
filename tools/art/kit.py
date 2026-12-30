import sys; sys.path.insert(0,'work/gfx/bake')
import numpy as np, struct, json
from sdf import *
# name: sRGB hex, metal, rough, glow
MAT=dict(
 armor=('73797b',.85,.44,0), armor2=('4c5254',.85,.50,0), steel=('8b9094',.95,.34,0), gun=('3a3e43',.9,.40,0), dark=('1d1f22',.6,.55,0), blade=('b9bec2',1,.25,0), brass=('a8823c',.95,.36,0),
 cloth=('2f3133',0,.93,0), cloth2=('4a4538',0,.95,0), scarf=('8e2f1b',0,.95,0), leather=('4a3524',0,.62,0), glove=('2a221c',0,.58,0), rubber=('191919',0,.7,0), wood=('5a3b25',0,.55,0),
 skin=('a5785c',0,.55,0), pale=('a59a86',0,.5,0), pale2=('8d7a6c',0,.48,0), sore=('7a4238',0,.42,0), bone=('c9bb97',0,.5,0), hide=('54412f',0,.75,0), rust=('674636',.8,.62,0), iron=('4d4743',.85,.55,0), red=('6b1c13',.7,.45,0), black=('242021',.75,.45,0), mouth=('1a0908',0,.5,0),
 blue=('59cfff',0,.4,1), ember=('ff6a1e',0,.4,1), eye=('ff3416',0,.4,1), eyeY=('ffb020',0,.4,1), white=('fff1d0',0,.4,1),
 stone=('8f8a82',0,.9,0), rock=('6d665e',0,.95,0), green=('4b5239',.55,.55,0), yellow=('8f6b22',.6,.5,0), orange=('99421a',.6,.5,0), paint=('c9c2b2',.2,.6,0), teal=('2f6f78',.5,.5,0))
def srgb(h): return np.array([int(h[i:i+2],16) for i in (0,2,4)],np.float32)/255
class Model:
    def __init__(s,name,scale=1.,aoR=.16,ground=None,seed=1,grime=(.16,.13,.1),grimeAmt=.35): s.name=name; s.parts=[]; s.scale=scale; s.aoR=aoR; s.ground=ground; s.seed=seed; s.grime=np.array(grime,np.float32); s.ga=grimeAmt
    def add(s,name,mat,f,vox=.008,tris=300,bone=0,group=0,sym=None,bone2=None,off=(0,0,0),tint=1.,cull=True):
        """sym: also emit the x-mirrored copy bound to bone2."""
        s.parts.append(dict(name=name,mat=mat,f=f,vox=vox,tris=tris,bone=bone,group=group,sym=sym,bone2=bone2,off=off,tint=tint,cull=cull)); return f
    def bake(s,dens=1.):
        P=[];N=[];C=[];B=[];J=[];F=[];n0=0
        for g in sorted({p['group'] for p in s.parts}):
            ps=[p for p in s.parts if p['group']==g]; fs_=[]
            for p in ps: fs_.append(p['f']); 
            for p in ps:
                if p['sym']: fs_.append(mirror_only(p['f']))
            for p in ps:
                try: v,n,f=mesh(p['f'],p['vox'],p['tris']*dens)
                except ValueError: print('  EMPTY',s.name,p['name']); continue
                others=[q for q in fs_ if q is not p['f']]
                near=[q for q in others if (q.lo<p['f'].hi+s.aoR).all() and (q.hi>p['f'].lo-s.aoR).all()]
                if near and p['cull']:
                    d=np.min([q(v) for q in near],0); hid=d<-.006; f=f[~hid[f].all(1)]
                    use=np.zeros(len(v),bool); use[f.ravel()]=1; idx=np.cumsum(use)-1; v,n,f=v[use],n[use],idx[f]
                if len(f)==0: print('  empty',p['name']); continue
                allf=lambda q:np.min([p['f'](q)]+[x(q) for x in near],0)
                occ=np.zeros(len(v),np.float32); W=0
                for t in (.012,.03,.07,.13,.22):
                    t=t*s.aoR/.16; w=1/(1+t*4/s.aoR*.16); d=allf(v+n*t); occ+=w*np.clip(1-d/t,0,1); W+=w
                ao=np.clip(1-occ/W*1.15,.12,1)
                if s.ground is not None: ao*=np.clip(.45+(v[:,1]-s.ground)/(s.aoR*2.2)*.55,.45,1)
                e=p['vox']*.62; cv=-6*p['f'](v)
                for i in range(3):
                    for q in (-e,e): d=np.zeros(3,np.float32); d[i]=q; cv=cv+p['f'](v+d)
                cv=cv/e; wear=np.clip(cv*1.25-.16,0,1); cav=np.clip(-cv*.9-.1,0,1)
                hx,me,ro,gl=MAT[p['mat']]; base=srgb(hx)*p['tint']; r=vn(v+s.seed,9/ (s.aoR/.16))*.5+vn(v*1.7+s.seed,31/(s.aoR/.16))*.35
                col=base[None]*(1+r[:,None]*.13); 
                if not gl:
                    k=np.clip(cav*.7+(1-ao)*.55+np.clip(r,0,1)*.25,0,1)*s.ga; 
                    if s.ground==None and s.name[0] in 'hf' : k=np.clip(k+np.clip(.42-v[:,1],0,.42)*.9*(p['name'] in('boot','greave','shin','leg','toe','knee')),0,.8)
                    col=col*(1-k[:,None])+s.grime*k[:,None]
                    ed=(me<.5)*wear*.22; col=col*(1+ed[:,None])
                pbr=np.stack([np.full(len(v),me),np.full(len(v),ro)+ (1-ao)*.12,ao,wear*(1 if me>.4 else .3)],1)
                def put(v,n,f,bn):
                    nonlocal n0
                    j=np.zeros((len(v),3),np.float32)
                    if isinstance(bn,tuple): a,b,y0,y1=bn; t=np.clip((v[:,1]-y0)/(y1-y0),0,1); t=t*t*(3-2*t); j[:,0]=a; j[:,1]=b; j[:,2]=t
                    else: j[:,0]=bn; j[:,1]=bn; j[:,2]=1
                    P.append(v+np.array(p['off'],np.float32)*0); N.append(n); C.append(np.concatenate([np.clip(col,0,1),np.full((len(v),1),gl,np.float32)],1)); B.append(pbr); J.append(j); F.append(f+n0); n0+=len(v)
                put(v,n,f,p['bone'])
                if p['sym']: m=np.array([-1,1,1],np.float32); put(v*m,n*m,f[:,::-1],p['bone2'] if p['bone2'] is not None else p['bone'])
        P,N,C,B,J,F=map(np.concatenate,(P,N,C,B,J,F)); print(s.name,'verts',len(P),'tris',len(F)); s.P=P*s.scale; s.N=N;s.C=C;s.B=B;s.J=J;s.F=F; return s
def mirror_only(a): 
    m=np.array([-1,1,1],np.float32); return S(lambda p:a(p*m),[-a.hi[0],a.lo[1],a.lo[2]],[-a.lo[0],a.hi[1],a.hi[2]])
def pack(models,path,extra=None):
    """Header JSON + planar arrays: pos i16x3, nrm i8x3+pad, col u8x4, pbr u8x4, [bone u8x2, weight u8, pad], idx u16/u32."""
    out=bytearray(); head={}
    for m in models:
        lo,hi=m.P.min(0),m.P.max(0); c=(lo+hi)/2; k=float(np.abs(m.P-c).max())/32767; h={'v':len(m.P),'i':len(m.F)*3,'c':[round(float(x),6) for x in c],'k':k,'at':len(out),'skin':int(m.J.max()>0)}
        z=lambda a,t:np.concatenate([a,np.zeros((len(a),1))],1).astype(t).tobytes()
        def w(b):
            while len(out)%4: out.append(0)
            out.extend(b)
        w(np.round((m.P-c)/k).astype(np.int16).tobytes()); w(z(np.round(np.clip(m.N,-1,1)*127),np.int8)); w(np.round(m.C*255).astype(np.uint8).tobytes()); w(np.round(np.clip(m.B,0,1)*255).astype(np.uint8).tobytes())
        if h['skin']: w(z(np.stack([m.J[:,0],m.J[:,1],np.round(m.J[:,2]*255)],1),np.uint8))
        w(m.F.ravel().astype(np.uint16 if len(m.P)<65536 else np.uint32).tobytes())
        while len(out)%4: out.append(0)
        head[m.name]=h
    j=json.dumps({'m':head,**(extra or {})}).encode(); j+=b' '*(-len(j)%4); open(path,'wb').write(struct.pack('<I',len(j))+j+out); print(path,len(j)+len(out)+4)
