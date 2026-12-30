import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
A='work/gfx/dl/aframe-enviropacks-0.10.0/package/asset/'
O='work/gfx/out/tex/'
rng=np.random.default_rng(7)
def load(p,n): return np.asarray(Image.open(A+p).convert('RGB').resize((n,n),Image.LANCZOS)).astype(np.float32)/255
def save(a,name,q): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(O+name+'.webp',quality=q,method=6)
def noise(n,scale,beta=2.,seed=None):   # periodic noise, features about `scale` px, unit variance
    r=np.random.default_rng(seed) if seed is not None else rng
    f=np.fft.fftfreq(n)[:,None]**2+np.fft.rfftfreq(n)[None]**2; f=np.sqrt(f); lo=1/scale
    amp=1/np.maximum(f,lo)**(beta/2+.5); amp[f<lo*.35]=0
    x=np.fft.irfft2(np.fft.rfft2(r.standard_normal((n,n)))*amp,s=(n,n)); x-=x.mean(); return (x/x.std()).astype(np.float32)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def warp(img,dx,dy):
    n=img.shape[0]; y,x=np.mgrid[0:n,0:n]; c=[(y+dy)%n,(x+dx)%n]
    if img.ndim==2: return ndi.map_coordinates(img,c,order=1,mode='grid-wrap')
    return np.stack([ndi.map_coordinates(img[...,i],c,order=1,mode='grid-wrap') for i in range(img.shape[2])],-1)
def normal(h,k):  # height px -> normal
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*k
    n=np.stack([-gx,gy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def nblend(a,b): n=np.stack([a[...,0]+b[...,0],a[...,1]+b[...,1],a[...,2]*b[...,2]],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
def pack(n,rough): return np.dstack([n[...,0]*.5+.5,n[...,1]*.5+.5,rough])
def desat(c,s): l=c@np.array([.3,.59,.11],np.float32); return l[...,None]*(1-s)+c*s
def layout(n,rows,cols,gap,wob,seed,jit=.28):
    """Coursed stones on a torus. Returns id map and distance (px) to the nearest joint."""
    r=np.random.default_rng(seed); hs=r.uniform(1-jit,1+jit,rows); ys=np.r_[0,np.cumsum(hs/hs.sum())]*n
    y,x=np.mgrid[0:n,0:n].astype(np.float32); x=(x+noise(n,n/9,2.4,seed+1)*wob)%n; y=(y+noise(n,n/9,2.4,seed+2)*wob)%n
    ids=np.zeros((n,n),int); d=np.full((n,n),1e9,np.float32); k=0; box={}
    for j in range(rows):
        ws=r.uniform(1-jit*1.4,1+jit*1.4,cols); xs=np.r_[0,np.cumsum(ws/ws.sum())]*n; off=r.uniform(0,n)
        for i in range(cols):
            u=(x-off-xs[i])%n; w=xs[i+1]-xs[i]; m=(y>=ys[j])&(y<ys[j+1])&(u<w)
            du=np.minimum(u,w-u); dv=np.minimum(y-ys[j],ys[j+1]-y); rr=gap*3.2
            a=np.maximum(rr-du,0); b=np.maximum(rr-dv,0); e=np.where((a>0)&(b>0),rr-np.hypot(a,b),np.minimum(du,dv))
            ids[m]=k; d[m]=e[m]; box[k]=(u,y-ys[j],w,ys[j+1]-ys[j]); k+=1
    return ids,d-gap,k,box
def cracks(n,count,seed,steps=(60,200)):
    r=np.random.default_rng(seed); m=np.zeros((n,n),np.float32)
    def walk(x,y,a,L,w):
        for s in range(L):
            a+=r.normal(0,.22); x+=np.cos(a)*1.6; y+=np.sin(a)*1.6; ww=w*(1-s/L)
            X,Y=int(x),int(y)
            for i in range(-2,3):
                for j in range(-2,3):
                    v=np.clip(ww-np.hypot(X+i-x,Y+j-y)+.6,0,1); m[(Y+j)%n,(X+i)%n]=max(m[(Y+j)%n,(X+i)%n],v)
            if r.random()<.012 and L>40: walk(x,y,a+r.choice([-1,1])*r.uniform(.5,1.1),L//2,ww*.8)
    for _ in range(count): walk(r.uniform(0,n),r.uniform(0,n),r.uniform(0,6.28),int(r.integers(*steps)),r.uniform(.8,1.9))
    return m
def rocks(n):
    a=load('rock_05_2k_jpg/rock_05_diff_2k.jpg',n); nr=load('rock_05_2k_jpg/rock_05_nor_2k.jpg',n)*2-1; ro=load('rock_05_2k_jpg/rock_05_rough_2k.jpg',n)[...,0]; ao=load('rock_05_2k_jpg/rock_05_ao_2k.jpg',n)[...,0]
    s=load('sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg',n); sn=load('sandstone_cracks_2k_jpg/sandstone_cracks_nor_2k.jpg',n)*2-1; sr=load('sandstone_cracks_2k_jpg/sandstone_cracks_rough_2k.jpg',n)[...,0]; sao=load('sandstone_cracks_2k_jpg/sandstone_cracks_AO_2k.jpg',n)[...,0]
    return a,nr,ro,ao,s,sn,sr,sao
def lum(c): return c@np.array([.3,.59,.11],np.float32)
def stonebase(n,mix_seed):
    a,nr,ro,ao,s,sn,sr,sao=rocks(n); m=smooth(-.6,.9,noise(n,n/3,2.2,mix_seed))[...,None]
    la=lum(a); la=la/la.mean(); ls=lum(s); ls=ls/ls.mean()
    tone=np.array([.50,.475,.44],np.float32)
    A=desat(a/lum(a).mean()*.46,.42); B=(ls**1.25)[...,None]*tone
    alb=A*(1-m)+B*m; N=nr*(1-m)+sn*m; N[...,:2]*=1.25; N/=np.linalg.norm(N,axis=-1,keepdims=True)
    return alb*(.45+.55*(ao[...,None]*(1-m)+sao[...,None]*m)),N,(ro*(1-m[...,0])+sr*m[...,0]),la*(1-m[...,0])+ls*m[...,0]
def floor(n=2048):
    alb,N,ro,l=stonebase(n,11); ids,d,k,box=layout(n,6,5,5,5.5,21); r=np.random.default_rng(3)
    out=np.zeros_like(alb); NN=np.zeros_like(N); R=np.zeros((n,n),np.float32); tilt=np.zeros((n,n,2),np.float32); H=np.zeros((n,n),np.float32)
    for i in range(k):
        m=ids==i; oy,ox=r.integers(0,n,2); rot=r.integers(0,2)
        f=lambda q:(np.roll(q,(oy,ox),(0,1)) if not rot else np.roll(q[::-1,::-1],(oy,ox),(0,1)))
        c=1+r.normal(0,.13); w=r.normal(0,.03); t=np.array([1+w,1,1-w],np.float32)*c
        out[m]=(f(alb)*t)[m]; q=f(N).copy(); q[...,:2]*=-1 if rot else 1; NN[m]=q[m]; R[m]=f(ro)[m]; tilt[m]=r.normal(0,.02,2); H[m]=r.uniform(-1,1)
    edge=noise(n,60,1.6,31)*3.2+noise(n,300,2,33)*3; dd=d-np.maximum(edge,0)*1.4
    h=smooth(-6,13,dd)*9; cr=cracks(n,26,5,(90,420)); h-=cr*5
    N2=normal(ndi.gaussian_filter(h,1.1,mode='wrap'),.62); NN=nblend(NN,N2); NN[...,:2]+=tilt*smooth(0,10,dd)[...,None]; NN/=np.linalg.norm(NN,axis=-1,keepdims=True)
    joint=1-smooth(-5,4,dd); dirt=np.array([.115,.098,.082],np.float32)*(1+noise(n,14,1.5,8)[...,None]*.22); moss=np.array([.12,.125,.07],np.float32)*(1+noise(n,8,1.2,9)[...,None]*.3)
    mk=smooth(.2,1.4,noise(n,420,2.1,41)); fill=dirt*(1-mk[...,None])+moss*mk[...,None]
    grime=smooth(-.2,1.8,noise(n,500,2,51))*.42+smooth(16,0,dd)*.22
    out=out*(1-grime[...,None]*np.array([.85,.9,1.],np.float32)); out*=1+(smooth(2,7,dd)*smooth(16,8,dd)*.16)[...,None]
    out=out*(1-joint[...,None])+fill*joint[...,None]; out*=(1-cr*.72)[...,None]
    mo=(mk*smooth(26,0,dd+noise(n,40,1.6,61)*10)*.55)[...,None]; out=out*(1-mo)+moss*1.3*mo
    R=np.clip(R*.55+.38+joint*.2,0,1)
    out=np.clip(out*1.05,0,1); print('floor mean',out.mean((0,1)))
    save(out,'floor',74); im=pack(NN,R); im=np.asarray(Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS))/255.; save(im,'floor_n',80)
def stone(n=1024):
    alb,N,ro,l=stonebase(n,17); cr=cracks(n,7,15,(60,260)); pit=smooth(1.5,2.6,noise(n,10,1.2,71)); h=-cr*4-pit*2+noise(n,120,2.2,72)*2.2
    N=nblend(N,normal(ndi.gaussian_filter(h,.9,mode='wrap'),.5)); st=smooth(-.3,1.6,noise(n,300,2,73))[...,None]
    alb=alb*(1-cr[...,None]*.65)*(1-pit[...,None]*.35)*(1-st*np.array([.22,.25,.3],np.float32)); print('stone',alb.mean((0,1)))
    save(alb*1.16,'stone',76); save(pack(N,np.clip(ro*.4+.52,0,1)),'stone_n',80)
def masonry(n=1024):
    alb,N,ro,l=stonebase(n,19); ids,d,k,box=layout(n,8,5,2.4,1.8,29,.2); r=np.random.default_rng(13)
    out=np.zeros_like(alb); NN=np.zeros_like(N); tilt=np.zeros((n,n,2),np.float32); H=np.zeros((n,n),np.float32)
    for i in range(k):
        m=ids==i; s=tuple(r.integers(0,n,2)); c=1+r.normal(0,.12); w=r.normal(0,.018); out[m]=(np.roll(alb,s,(0,1))*np.array([1+w,1,1-w],np.float32)*c)[m]; NN[m]=np.roll(N,s,(0,1))[m]; tilt[m]=r.normal(0,.035,2)
    dd=d-np.maximum(noise(n,40,1.6,81),0)*2.6; miss=0
    h=smooth(-3,8,dd)*7; NN=nblend(NN,normal(ndi.gaussian_filter(h,.9,mode='wrap'),.75)); NN[...,:2]+=tilt; NN/=np.linalg.norm(NN,axis=-1,keepdims=True)
    j=(1-smooth(-3,2,dd))[...,None]; mort=np.array([.17,.155,.14],np.float32)*(1+noise(n,8,1.2,82)[...,None]*.2); out=out*(1-j)+mort*j
    drip=ndi.gaussian_filter(np.random.default_rng(4).standard_normal((n,n)),(90,3.5),mode='wrap'); drip=smooth(.3,2.4,drip/drip.std())*.4
    out*=1-(drip+smooth(10,0,dd)*.18)[...,None]*np.array([.9,.95,1],np.float32); print('mas',out.mean((0,1)))
    save(out*1.12,'masonry',74); save(pack(NN,np.clip(ro*.4+.52,0,1)),'masonry_n',78)
def detail(n=512):
    r=np.random.default_rng(5); g=noise(n,60,1.5,91)*.5+noise(n,9,1.2,92)*.35; sc=np.zeros((n,n),np.float32)
    for _ in range(230):
        x,y=r.uniform(0,n,2); a=r.normal(.6,.7); L=int(r.exponential(38))+6; v=r.uniform(.25,1)
        for s in range(L): sc[int(y+np.sin(a)*s)%n,int(x+np.cos(a)*s)%n]+=v*(1-s/L)
    metal=.5+g*.13+ndi.gaussian_filter(sc,.55,mode='wrap')*.5-smooth(1.2,2.4,noise(n,26,1.5,93))*.3
    # leather: small cells
    p=r.uniform(0,n,(2600,2)); from scipy.spatial import cKDTree
    t=cKDTree(p,boxsize=n); y,x=np.mgrid[0:n,0:n]; q,_=t.query(np.stack([y,x],-1).reshape(-1,2).astype(float),k=2,workers=-1); e=(q[:,1]-q[:,0]).reshape(n,n)
    leather=.62*smooth(0,3.2,e)+.18+noise(n,80,1.8,94)*.09-smooth(1.3,2.2,noise(n,200,2,95))*.1
    w=8; u=(x%w)/w*np.pi; v=(y%w)/w*np.pi; ch=((x//w+y//w)%2); cloth=.36+.34*np.where(ch==0,np.sin(u),np.sin(v))+noise(n,70,1.7,96)*.09+noise(n,3,.6,97)*.05
    save(np.dstack([metal,leather,cloth]),'detail',84)
def sprites(c=256):
    y,x=np.mgrid[0:c,0:c].astype(np.float32); X=(x-c/2+.5)/(c/2); Y=(y-c/2+.5)/(c/2); R=np.hypot(X,Y); T=np.arctan2(Y,X); cells=[]
    def puff(seed,sharp=.55,hole=.3):
        n=noise(c,90,2.3,seed); n2=noise(c,30,2,seed+50); den=smooth(.98,.12,R+n*.13+n2*.05)*np.clip(.75+n2*hole,0,1.3); den*=smooth(1,.72,R)
        lit=ndi.gaussian_filter(den,2.2); g=(np.roll(lit,5,0)-np.roll(lit,-5,0))+.5*(np.roll(lit,5,1)-np.roll(lit,-5,1)); L=np.clip(.62-g*.95+n2*.04,0,1); return L,np.clip(den,0,1)
    for s in range(4): L,a=puff(100+s); cells.append((L,a,np.clip(a*1.4-.35,0,1)))
    for s in range(2): L,a=puff(200+s,hole=.75); a=a*np.clip(.75+noise(c,40,1.8,210+s)*.5,0,1.2); cells.append((np.clip(a*1.1,0,1),np.clip(a,0,1),np.clip(a*1.7-.7,0,1)))
    r=np.random.default_rng(8)
    # muzzle flash, seen head on
    f=np.zeros_like(R)
    for i in range(7): a=i/7*6.283+r.normal(0,.16); w=r.uniform(.10,.2); L=r.uniform(.6,.95); da=np.abs((T-a+np.pi)%(2*np.pi)-np.pi); f=np.maximum(f,smooth(w*(1-R/L)+.03,0,da)*smooth(L,.05,R))
    f=np.clip(f+smooth(.45,0,R),0,1)*np.clip(.9+noise(c,26,1.6,301)*.2,0,1.2); cells.append((f,f,np.clip(f*1.6-.6,0,1)))
    # flash from the side: tongue toward +x
    u=(X+1)/2; wd=.30*np.sin(np.clip(u*1.02,0,1)**.55*np.pi)*(1-u*.35)+.02; f=smooth(1,.1,np.abs(Y)/wd*(1+noise(c,24,1.8,302)*.13))*smooth(1,.75,u)*smooth(0,.05,u); cells.append((f,f,np.clip(f*1.5-.45,0,1)))
    dot=np.exp(-R*R*7)*smooth(1,.8,R); cells.append((dot,dot,smooth(.35,0,R)))
    # blood mist, blood drops
    L,a=puff(401,hole=.9); a=np.clip(a*(1+noise(c,12,1.4,402)*.45),0,1); cells.append((.8+0*a,a*.9,a*0))
    d=np.zeros_like(R)
    for i in range(46): q=r.uniform(0,6.28); s=r.uniform(.05,.82)**.8; rr=r.uniform(.015,.07)*(1.15-s); d=np.maximum(d,smooth(rr,rr*.6,np.hypot(X-np.cos(q)*s,Y-np.sin(q)*s)))
    cells.append((.8+0*d,d,d*0))
    ring=np.exp(-((R-.8)/.075)**2)*(1+noise(c,60,2,403)*.16); cells.append((ring,np.clip(ring,0,1),ring*0))
    # decals: scorch, bullet hole, blood pool, rubble crack
    n=noise(c,70,2,501); a=smooth(.95,.2,R+n*.13)*np.clip(.9+noise(c,10,1.3,502)*.12,0,1); rays=smooth(.2,1.3,np.sin(T*17+n*1.5)+noise(c,30,1.5,503)*.4)*smooth(1,.4,R)*.4; cells.append((.25+.5*smooth(.1,.7,R),np.clip(a+rays*(1-a),0,1)*smooth(1,.9,R),a*0))
    h=R+noise(c,34,1.7,504)*.05; a=smooth(.6,.3,h); star=np.zeros_like(R)
    for i in range(6): q=i/6*6.283+r.normal(0,.3); da=np.abs((T-q+np.pi)%(2*np.pi)-np.pi)*R; star=np.maximum(star,smooth(.028,.0,da)*smooth(.95,.3,R))
    cells.append((np.where(h<.27,.12,.95)*(1-star*.6),np.clip(np.maximum(a*.9,star*.8),0,1),a*0))
    b=smooth(.62,.56,R+noise(c,80,2,505)*.12)
    for i in range(30): q=r.uniform(0,6.28); s=r.uniform(.5,.93); rr=r.uniform(.012,.06)*(1.2-s); b=np.maximum(b,smooth(rr,rr*.6,np.hypot(X-np.cos(q)*s,Y-np.sin(q)*s)))
    cells.append((.55+.3*ndi.gaussian_filter(b,9),b,b*0))
    beam=np.exp(-(X/.34)**2)*.55+np.exp(-(X/.1)**2)*.6; beam*=smooth(-1,-.2,Y)*smooth(1,.96,Y); cells.append((beam,np.clip(beam,0,1),beam*0))
    at=np.zeros((c*4,c*4,3),np.float32)
    for i,(L,a,h) in enumerate(cells): at[(i//4)*c:(i//4+1)*c,(i%4)*c:(i%4+1)*c]=np.dstack([L,a,h])
    save(at,'fx',82)
def sky():
    im=Image.open(A+'backstops/the_sky_is_on_fire.jpg').convert('RGB').resize((4096,2048),Image.LANCZOS); a=np.asarray(im).astype(np.float32)/255
    Image.fromarray((a[600:1100]*255).astype(np.uint8)).resize((2048,250)).save('work/gfx/skystrip.png'); np.save('work/gfx/sky.npy',a[:1100])
if __name__=='__main__':
    for f in sys.argv[1:]: globals()[f]()
