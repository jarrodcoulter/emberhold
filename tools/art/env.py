from kit import *
# Perimeter bays: 5.4 m wide, origin at ground centre, +z faces the courtyard. Towers: origin at ground.
def arch(cx,y0,w,spring,dz=3.,k=1.15):
    """Pointed opening: straight to `spring`, then two arcs."""
    R=w*2*k; a=S(lambda p:np.maximum(np.hypot(p[:,0]-(cx+w-R),np.maximum(p[:,1]-spring,0))-R,np.hypot(p[:,0]-(cx-w+R),np.maximum(p[:,1]-spring,0))-R),(cx-w,y0,-dz),(cx+w,spring+R,dz))
    return S(lambda p:np.maximum(np.maximum(a(p),y0-p[:,1]),np.abs(p[:,2])-dz),a.lo,a.hi)
def ruin(a,h,amp,sc=.5,seed=0,tilt=0): # torn-off top
    def f(p): q=p*np.array([1,.35,1],np.float32); return np.maximum(a(p),p[:,1]-(h+tilt*p[:,0]+vn(q+seed*7.7,sc)*amp+np.round(vn(q+seed*3.1,1.7)*1.6)*.28))
    return S(f,a.lo,a.hi)
def buttress(x,h):
    b=u(box((x,h*.30,.05),(.62,h*.30,.62),.03),box((x,h*.5,.0),(.5,h*.5,.5),.03),box((x,.35,.05),(.72,.35,.68),.05),box((x,h*.60,.03),(.66,.09,.66),.03),box((x,h,.0),(.6,.13,.6),.04)); return b
def pinnacle(x,h): return u(box((x,h+.5,0),(.36,.5,.36),.03),cyl((x,h+1.95,0),1.0,.36,ax=1,r2=.04,sides=4,ry=.785),*[box((x+.27*c,h+1.05,.27*s),(.09,.25,.09),.03) for c in(-1,1) for s in(-1,1)],ell((x,h+3.0,0),(.12,.14,.12)))
def wallslab(h): return u(box((0,h/2,-.1),(2.72,h/2,.42),.02),box((0,.45,-.05),(2.72,.45,.56),.05),box((0,2.55,-.02),(2.72,.11,.54),.04))
def frame(w,sp,y0,d=.12): # moulding round an opening
    o=arch(0,y0-.0,w+.24,sp,.52); i=arch(0,y0-1,w,sp,2); return sub(o,i)
def bay(kind):
    m=Model('bay%d'%kind,aoR=.9,ground=0,seed=kind*3+1,grimeAmt=.55); w,sp,y0=1.42,5.0,2.75
    if kind==3:
        n=arch(0,2.75,.95,4.7,2.); wall=sub(wallslab(8.2),S(lambda p:np.maximum(n(p),-.18-p[:,2]),n.lo,n.hi)); wall=ruin(wall,7.9,.5,.5,5)
        m.add('w','stone',wall,.08,1500,cull=False); m.add('f','stone',S(lambda p:np.maximum(frame(.95,4.7,2.75)(p),-.1-p[:,2]),(-1.3,2.7,-.1),(1.3,7,.55)),.055,500,tint=1.12)
        st=statue(); m.add('st','stone',at(st,(0,2.7,.17),None,1.32),.04,1700,tint=1.08); m.add('ped','stone',box((0,2.62,.2),(.5,.16,.42),.04),.05,120)
    else:
        op=arch(0,y0,w,sp,2.); wall=sub(wallslab([9.0,6.4,3.6][kind]+.6),op); wall=ruin(wall,[8.9,5.6,3.0][kind],[.35,1.1,.8][kind],.42,kind,[0,-.35,.25][kind]); m.add('w','stone',wall,.08,1500,cull=False)
        cut=lambda a:ruin(a,[9.5,5.2,3.4][kind],[.0,1.2,.6][kind],.5,kind+3,[0,-.5,.2][kind]); m.add('f','stone',cut(frame(w,sp,y0)),.055,560,tint=1.14)
        T=u(*[box((x,y0+1.7,0),(.065,1.75,.13),.02) for x in(-.47,.47)],sub(arch(0,y0,w,sp,.12),arch(-.95,y0-1,.42,4.15,1),arch(0,y0-1,.41,4.45,1),arch(.95,y0-1,.42,4.15,1),cyl((0,5.75,0),1,.42,ax=2),cyl((-.62,5.1,0),1,.2,ax=2),cyl((.62,5.1,0),1,.2,ax=2),cyl((0,6.45,0),1,.16,ax=2)),
            *[sub(cyl((0,5.75,0),.1,.42,ax=2,rd=.01),*[cyl((np.cos(a)*.2,5.75+np.sin(a)*.2,0),.5,.165,ax=2) for a in np.arange(4)*1.5708+.785])])
        if kind<2: m.add('t','stone',cut(T),.05,1000,tint=1.05)
        if kind: rub=u(*[rough(box((r.uniform(-2.2,2.2),s*.45,.35+r.uniform(-.35,.42)),(s,s*.62,s*.8),.04,rx=r.uniform(-.4,.4),ry=r.uniform(0,3),rz=r.uniform(-.4,.4)),.04,4) for r in[np.random.default_rng(kind)] for s in r.uniform(.13,.36,13)]); m.add('r','stone',rub,.055,900)
    h=[8.0,6.4,4.4,8.0][kind]; b=buttress(-2.7,h); m.add('b','stone',b if kind in(0,3) else ruin(b,[0,6.2,3.9][kind],.7,.8,kind+9),.075,900,tint=1.06)
    if kind in(0,3): m.add('p','stone',pinnacle(-2.7,h),.055,700,tint=1.1)
    return m
def statue(): # hooded knight leaning on a sword, 1.8 m
    return u(cap((0,.1,0),(0,1.15,0),.30,.20,sq=(1,1,.8)),ell((0,1.2,0),(.29,.22,.19)),ell((0,1.55,-.0),(.135,.17,.15)),cap((-.27,1.25,0),(-.2,.98,.18),.085,.07),cap((.27,1.25,0),(.2,.98,.18),.085,.07),cap((-.2,.98,.18),(0,.92,.27),.065,.055),cap((.2,.98,.18),(0,.92,.27),.065,.055),k=.06)-ell((0,1.52,.13),(.075,.105,.07))|box((0,.5,.27),(.035,.46,.014),.006)|box((0,.86,.27),(.13,.022,.022),.008)|ell((0,1.04,.27),(.035,.035,.035))
def towerA(): # broken cathedral spire
    m=Model('towA',aoR=3,ground=0,seed=3); b=u(box((0,12,0),(3.4,12,3.4),.1),*[box((x,9,z),(.8,9,.8),.1) for x in(-3.4,3.4) for z in(-3.4,3.4)],box((0,14,0),(3.8,.3,3.8),.08),box((0,24,0),(3.9,.5,3.9),.1))
    op=[arch(x,15.5,.8,20.5,9.) for x in(-1.5,1.5)]; sw=lambda a:S(lambda p:a(p[:,[2,1,0]]),a.lo[[2,1,0]],a.hi[[2,1,0]]); b=sub(b,*op,*[sw(o) for o in op],arch(0,4,1.1,8,9)); m.add('b','stone',b,.3,2000,cull=False)
    sp=u(cyl((0,33,0),9,3.2,ax=1,r2=.15,sides=8),*[cyl((x,27,z),3,.7,ax=1,r2=.05,sides=4) for x in(-3.4,3.4) for z in(-3.4,3.4)]); m.add('s','stone',ruin(sp,37,2.,.15,2,.8),.28,900,tint=.9); return m
def towerB(): # gutted block
    m=Model('towB',aoR=3,ground=0,seed=4); b=sub(box((0,9,0),(6,9,4.5),.1),box((0,10,0),(5.3,12,3.8),.1)); b=u(b,*[box((0,y,0),(6.25,.22,4.75),.05) for y in(5,10,15)],*[box((x,9,z),(.4,9,.4),.05) for x in(-6,-2,2,6) for z in(-4.5,4.5)])
    b=sub(b,*[arch(x,y,.85,y+2.1,9.) for x in(-4,0,4) for y in(1.2,6.2,11.2)],*[box((0,y+1.6,z),(9,1.5,.7),.05) for z in(-2,2) for y in(1.2,6.2,11.2)]); m.add('b','stone',ruin(b,14.5,3.4,.16,4,.35),.26,2600,cull=False); return m
def minster(): # landmark: twin-towered front with a rose window
    m=Model('minster',aoR=4,ground=0,seed=6); sx=lambda a:mirror(a); f=u(box((0,11,0),(6,11,1.4),.1),sx(box((8.4,16,0),(3,16,3),.1)),sx(box((11.3,11,0),(.7,11,3.3),.1)),sx(box((5.5,14,.4),(.7,14,2),.1)),box((0,10.4,.2),(12,.3,2.4),.08),sx(box((8.4,24,0),(3.4,.35,3.4),.08)),sx(box((8.4,32,0),(3.4,.4,3.4),.08)),S(lambda p:np.maximum(np.maximum(np.abs(p[:,0])*.82+(p[:,1]-22)*.57-3.6,np.abs(p[:,2])-1.2),20-p[:,1]),(-6,20,-1.3),(6,29,1.3)))
    f=sub(f,cyl((0,16,0),6,3.6,ax=2),arch(0,0,1.9,5,9.),sx(arch(8.4,2,1.2,6.5,9.)),sx(arch(7.5,13,.62,20,9.)),sx(arch(9.3,13,.62,20,9.)),sx(arch(8.4,25.4,1.3,29,9.))); m.add('b','stone',ruin(f,29.5,2.0,.13,7,-.62),.3,3400,cull=False)
    ros=u(sub(cyl((0,16,0),.4,3.7,ax=2),cyl((0,16,0),1,3.25,ax=2)),sub(cyl((0,16,0),.35,1.0,ax=2),cyl((0,16,0),1,.6,ax=2)),*[box((np.cos(a)*2.1,16+np.sin(a)*2.1,0),(1.25,.13,.3),.04,rz=a) for a in np.arange(12)/12*6.283]); m.add('r','stone',ros,.13,1500,tint=1.15)
    m.add('s','stone',u(cyl((-8.4,38.6,0),7,3.1,ax=1,r2=.1,sides=8),*[cyl((-8.4+a,34,b),2.6,.6,ax=1,r2=.05,sides=4) for a in(-2.9,2.9) for b in(-2.9,2.9)]),.3,900,tint=.9); return m
def misc():
    R=[]; m=Model('brazier',aoR=.3,seed=5); bowl=sub(ell((0,.0,0),(.52,.42,.52)),box((0,.45,0),(1,.42,1),.01),ell((0,.06,0),(.45,.36,.45))); m.add('b','iron',bowl,.022,300); m.add('r','iron',tor((0,.03,0),.51,.035,ax=1)|u(*[cap((np.cos(a)*.5,.02,np.sin(a)*.5),(np.cos(a)*.62,.24,np.sin(a)*.62),.03,.012) for a in np.arange(8)*.7854]),.02,320); m.add('f','iron',cyl((0,-.52,0),.14,.12,ax=1,r2=.2)|cyl((0,-.68,0),.04,.36,ax=1,rd=.02),.022,250)
    r=np.random.default_rng(3); m.add('c','dark',u(*[rough(ell((r.uniform(-.3,.3),.0,r.uniform(-.3,.3)),.11),.03,9) for _ in range(12)]),.03,140); m.add('e','ember',u(*[ell((r.uniform(-.28,.28),.02,r.uniform(-.28,.28)),(.09,.075,.09)) for _ in range(12)]),.025,120); R.append(m)
    m=Model('crater',aoR=.5,seed=6,grimeAmt=.6); L=[]
    for i in range(22): a=i/22*6.283+r.uniform(-.1,.1); s=r.uniform(.2,.42); d=1.5+r.uniform(-.12,.28); L.append(rough(box((np.cos(a)*d,s*.12,np.sin(a)*d),(s,s*.55,s*.7),.05,rx=r.uniform(-.5,.5),ry=-a+r.uniform(-.4,.4),rz=.45),.05,3.5))
    m.add('r','rock',u(*L,k=.03),.045,1200); m.add('l','ember',sub(rough(cyl((0,-.02,0),.045,1.42,ax=1),.02,5),rough(cyl((0,0,0),.3,.98,ax=1),.25,2.2)),.045,300); m.add('h','dark',cyl((0,-.03,0),.045,1.5,ax=1),.06,120,cull=False); R.append(m)
    m=Model('sandbag',aoR=.12,seed=8,grimeAmt=.4); m.add('b','cloth2',disp(box((0,0,0),(.30,.085,.17),.08),lambda p:-.018*(np.abs(p[:,0])>.24)+vn(p,9)*.008,.03),.02,220,tint=1.7); R.append(m)
    m=Model('tomb',aoR=.35,seed=9); return R
ALL={**{'bay%d'%i:(lambda i=i:bay(i)) for i in range(4)},'A':towerA,'B':towerB,'M':minster,'misc':misc}
def run(k): r=ALL[k](); r=r if isinstance(r,list) else [r]; [m.bake() for m in r]; [setattr(m,'parts',[]) for m in r]; return r
if __name__=='__main__':
    from multiprocessing import Pool; import time; t=time.time()
    with Pool(4) as p: r=p.map(run,list(ALL),chunksize=1)
    pack([m for x in r for m in x],'../out/models/env.bin'); print(time.time()-t)
