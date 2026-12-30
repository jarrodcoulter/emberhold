import numpy as np
from skimage import measure
import fast_simplification as fs
V=lambda *a:np.array(a,np.float32)
def rot(rx=0,ry=0,rz=0):
    cx,sx,cy,sy,cz,sz=np.cos(rx),np.sin(rx),np.cos(ry),np.sin(ry),np.cos(rz),np.sin(rz)
    return (np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])).astype(np.float32)
class S:
    def __init__(s,f,lo,hi): s.f=f; s.lo=np.array(lo,np.float32); s.hi=np.array(hi,np.float32)
    def __call__(s,p): return s.f(p)
    def __or__(a,b): return u(a,b)
    def __sub__(a,b): return sub(a,b)
    def __and__(a,b): return inter(a,b)
def _tr(c,R): c=V(*c); return (lambda p:p-c) if R is None else (lambda p:(p-c)@R)
def _bb(c,h,R): h=np.abs(V(*h)); e=h if R is None else np.abs(R)@h; return V(*c)-e,V(*c)+e
def box(c,h,r=.01,rx=0,ry=0,rz=0,taper=0,ax=1):
    """Rounded box, half sizes h. taper narrows x/z toward +axis."""
    R=rot(rx,ry,rz) if rx or ry or rz else None; t=_tr(c,R); hh=V(*h)-r
    def f(p):
        q=t(p)
        if taper: k=1-taper*np.clip(q[:,ax]/h[ax],-1,1); q=q/np.where(np.arange(3)==ax,1,k[:,None]) 
        q=np.abs(q)-hh; return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
    return S(f,*_bb(c,np.array(h)*(1+abs(taper)),R))
def ell(c,r,rx=0,ry=0,rz=0):
    R=rot(rx,ry,rz) if rx or ry or rz else None; t=_tr(c,R); r=V(*r) if np.ndim(r) else V(r,r,r)
    def f(p): q=t(p); k0=np.linalg.norm(q/r,axis=1); k1=np.linalg.norm(q/(r*r),axis=1); return np.where(k0<1e-3,-r.min(),k0*(k0-1)/np.maximum(k1,1e-6))
    return S(f,*_bb(c,r,R))
def cap(a,b,ra,rb=None,sq=(1,1,1)):
    a,b=V(*a),V(*b); rb=ra if rb is None else rb; sq=V(*sq); d=(b-a)/sq; L=d@d
    def f(p): q=(p-a)/sq; h=np.clip(q@d/L,0,1); return (np.linalg.norm(q-h[:,None]*d,axis=1)-(ra+(rb-ra)*h))*sq.min()
    m=max(ra,rb)*sq.max(); return S(f,np.minimum(a,b)-m,np.maximum(a,b)+m)
def cyl(c,h,r,ax=2,rd=.006,rx=0,ry=0,rz=0,r2=None,sides=0):
    """Cylinder along axis ax, half length h; r2 = radius at + end."""
    R=rot(rx,ry,rz) if rx or ry or rz else None; t=_tr(c,R); o=[i for i in range(3) if i!=ax]; r2=r if r2 is None else r2
    def f(p):
        q=t(p); 
        if sides: a=np.arctan2(q[:,o[1]],q[:,o[0]]); w=2*np.pi/sides; a=(a+w/2)%w-w/2; l=np.linalg.norm(q[:,o],axis=1)*np.cos(a)
        else: l=np.linalg.norm(q[:,o],axis=1)
        k=np.clip(q[:,ax]/h,-1,1)*.5+.5; x=l-(r+(r2-r)*k)+rd; y=np.abs(q[:,ax])-h+rd
        return np.hypot(np.maximum(x,0),np.maximum(y,0))+np.minimum(np.maximum(x,y),0)-rd
    e=[0,0,0]; e[ax]=h; e[o[0]]=e[o[1]]=max(r,r2)*1.05; return S(f,*_bb(c,e,R))
def tor(c,R_,r,ax=1,sq=(1,1,1),rx=0,ry=0,rz=0):
    R=rot(rx,ry,rz) if rx or ry or rz else None; t=_tr(c,R); sq=V(*sq); o=[i for i in range(3) if i!=ax]
    def f(p): q=t(p)/sq; return np.hypot(np.linalg.norm(q[:,o],axis=1)-R_,q[:,ax])*sq.min()-r
    e=np.full(3,R_+r)*sq; e[ax]=r; e=e+r; return S(f,*_bb(c,e,R))
def half(n,d): # keeps points with n.p < d
    n=V(*n); n=n/np.linalg.norm(n); return S(lambda p:p@n-d,V(-9,-9,-9),V(9,9,9))
def _sm(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def u(*s,k=0):
    s=[x for x in s if x is not None]
    def f(p):
        d=s[0](p)
        for x in s[1:]: e=x(p); d=np.minimum(d,e) if k==0 else _sm(d,e,k)
        return d
    return S(f,np.min([x.lo for x in s],0)-k*.3,np.max([x.hi for x in s],0)+k*.3)
def sub(a,*bs,k=0):
    def f(p):
        d=a(p)
        for b in bs: e=-b(p); d=np.maximum(d,e) if k==0 else -_sm(-d,-e,k)
        return d
    return S(f,a.lo,a.hi)
def inter(a,*bs,k=0):
    def f(p):
        d=a(p)
        for b in bs: e=b(p); d=np.maximum(d,e) if k==0 else -_sm(-d,-e,k)
        return d
    return S(f,np.max([a.lo]+[b.lo for b in bs],0),np.min([a.hi]+[b.hi for b in bs],0))
def shell(a,t): return S(lambda p:np.abs(a(p))-t,a.lo-t,a.hi+t)
def grow(a,t): return S(lambda p:a(p)-t,a.lo-t,a.hi+t)
def mirror(a): # both sides of x
    return S(lambda p:a(np.stack([np.abs(p[:,0]),p[:,1],p[:,2]],1)),[-a.hi[0],a.lo[1],a.lo[2]],[a.hi[0],a.hi[1],a.hi[2]])
_L=np.random.default_rng(2).standard_normal((32,32,32)).astype(np.float32)
def vn(p,s):
    q=p*s+17.3; i=np.floor(q).astype(int); f=q-i; f=f*f*(3-2*f); o=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): o=o+_L[(i[:,0]+a)&31,(i[:,1]+b)&31,(i[:,2]+c)&31]*(f[:,0] if a else 1-f[:,0])*(f[:,1] if b else 1-f[:,1])*(f[:,2] if c else 1-f[:,2])
    return o
def rough(a,amp,sc,sc2=0): return S(lambda p:a(p)+vn(p,sc)*amp+(vn(p,sc2)*amp*.5 if sc2 else 0),a.lo-amp*2,a.hi+amp*2)
def disp(a,fn,m=.02): return S(lambda p:a(p)+fn(p),a.lo-m,a.hi+m)
def at(a,c,R=None,s=1.): # place a copy
    R=np.eye(3,dtype=np.float32) if R is None else R; c=V(*c); cs=np.array([[ (a.lo,a.hi)[i>>j&1][j] for j in range(3)] for i in range(8)])@R.T*s+c
    return S(lambda p:a(((p-c)@R)/s)*s,cs.min(0),cs.max(0))
def grad(f,p,e=.0015):
    g=np.empty_like(p)
    for i in range(3): d=np.zeros(3,np.float32); d[i]=e; g[:,i]=f(p+d)-f(p-d)
    return g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-9)
def mesh(s,vox,tris,agg=5):
    lo,hi=s.lo-vox*2.5,s.hi+vox*2.5; n=np.maximum(np.ceil((hi-lo)/vox).astype(int),4)
    while n.prod()>5e6: vox*=1.15; n=np.maximum(np.ceil((hi-lo)/vox).astype(int),4)
    ax=[lo[i]+np.arange(n[i])*vox for i in range(3)]; vol=np.empty(n,np.float32); Y,Z=np.meshgrid(ax[1],ax[2],indexing='ij'); st=max(1,int(4e5//Y.size))
    for i in range(0,n[0],st):
        X=ax[0][i:i+st]; m=len(X); p=np.empty((m*Y.size,3),np.float32); p[:,0]=np.repeat(X,Y.size); p[:,1]=np.tile(Y.ravel(),m); p[:,2]=np.tile(Z.ravel(),m); vol[i:i+st]=s(p).reshape(m,*Y.shape)
    v,f,_,_=measure.marching_cubes(vol,0,gradient_direction='ascent'); v=(v*vox+lo).astype(np.float32)
    def proj(v,it=2):
        for _ in range(it): v=v-grad(s,v,vox*.3)*np.clip(s(v),-vox,vox)[:,None]*.9
        return v.astype(np.float32)
    v=proj(v)
    if len(f)>tris: v,f=fs.simplify(v,f,target_count=int(tris),agg=agg); v=proj(v.astype(np.float32),1)
    nn=grad(s,v,vox*.45); a,b,c=(v[f[:,i]] for i in range(3)); fn=np.cross(b-a,c-a)
    if (np.einsum('ij,ij->i',fn,nn[f[:,0]])).mean()<0: f=f[:,::-1]
    return v,nn.astype(np.float32),f.astype(np.int64)
