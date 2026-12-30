from kit import *
# Muzzle toward -z, up +y, origin at the pistol grip.
def gun(n): return Model(n,aoR=.07,seed=3,grimeAmt=.5)
def rail(z0,z1,y,w=.018): 
    f=box((0,y,(z0+z1)/2),(w,.008,abs(z1-z0)/2),.002); z=np.arange(z0+.012,z1-.008,.022); return sub(f,*[box((0,y+.009,q),(w*1.3,.006,.0055),.001) for q in z])
def screws(pts,r=.007): return u(*[cyl(p,.004,r,ax=0,rd=.002,sides=6) for p in pts])
def grip(z=0,y=0,rx=.28): return u(box((0,y-.075,z+.02),(.021,.078,.03),.017,rx=rx),box((0,y-.15,z+.044),(.024,.012,.034),.008,rx=rx),k=.01)
def guard(z=-.05,y=-.02): return sub(box((0,y-.03,z),(.009,.04,.046),.008),box((0,y-.026,z),(.03,.031,.037),.012))|box((0,y-.028,z+.006),(.005,.024,.006),.004,rx=-.2)
def ripsaw():
    m=gun('ripsaw'); body=u(box((0,.035,-.12),(.043,.062,.25),.014),box((0,.0,.10),(.036,.05,.12),.02),k=.02)
    body=sub(body,*[box((s*.048,.05,-.2-i*.036),(.012,.026,.010),.004,rx=.35) for i in range(4) for s in(-1,1)],box((.046,.06,-.02),(.008,.017,.055),.004),k=.003)
    m.add('body','gun',body,.0055,1500); m.add('shroud','iron',sub(box((0,.055,-.48),(.032,.036,.125),.012),*[cyl((0,.055,-.39-i*.045),.06,.0125,ax=0) for i in range(5)],box((0,.052,-.48),(.018,.02,.2),.01)),.005,900)
    m.add('barrel','steel',cyl((0,.052,-.52),.16,.0125)|cyl((0,.052,-.665),.035,.021,rd=.004)|cyl((0,.052,-.7),.006,.017),.004,400)
    m.add('rail','gun',rail(-.36,.06,.105),.004,500); m.add('sight','dark',sub(box((0,.137,-.10),(.022,.028,.032),.007),box((0,.139,-.10),(.013,.016,.05),.005)),.004,300); m.add('fsight','dark',box((0,.108,-.57),(.005,.026,.007),.002),.003,60)
    m.add('lens','ember',box((0,.139,-.105),(.011,.0135,.002),.001),.003,30)
    m.add('grip','rubber',grip()|guard(),.004,500); m.add('mag','gun',box((0,-.095,-.155),(.024,.095,.044),.01,rx=-.16)|box((0,-.185,-.142),(.028,.012,.05),.005,rx=-.16),.005,300); m.add('magb','brass',box((.0245,-.075,-.158),(.002,.05,.007),.001,rx=-.16),.003,40)
    m.add('stock','iron',sub(u(box((0,.012,.27),(.026,.036,.1),.012),box((0,-.022,.37),(.028,.085,.026),.012),k=.02),box((0,.002,.26),(.05,.012,.05),.01)),.0055,500); m.add('pad','rubber',box((0,-.022,.40),(.03,.09,.012),.008),.006,100)
    # saw housing and bar under the barrel
    m.add('housing','orange',sub(u(box((0,-.035,-.33),(.046,.05,.075),.016),cyl((0,-.035,-.27),.05,.052,ax=0,rd=.012),k=.015),cyl((.05,-.035,-.27),.01,.03,ax=0),cyl((-.05,-.035,-.27),.01,.03,ax=0)),.0055,700); m.add('hub','steel',cyl((0,-.035,-.27),.045,.018,ax=0,rd=.004,sides=6),.004,120)
    m.add('bar','blade',sub(box((0,-.045,-.6),(.0075,.046,.225),.005),*[cyl((0,-.045,-.48-i*.085),.03,.014,ax=0) for i in range(4)]),.0045,500)
    m.add('scr','steel',mirror(screws([(.044,.07,.03),(.044,.015,-.33),(.044,.07,-.33),(.037,-.01,.17)])),.003,240); m.add('fore','rubber',box((0,-.0,-.43),(.03,.018,.06),.01),.005,150)
    pts=[]; r=.049; z0,z1=-.4,-.785
    def loop(t): # chain path in the yz plane
        L=z0-z1; per=2*L+2*np.pi*r; s=t%1*per
        if s<L: return (-.045+r,z0-s,0)
        s-=L
        if s<np.pi*r: a=s/r; return (-.045+r*np.cos(a),z1-r*np.sin(a),a)
        s-=np.pi*r
        if s<L: return (-.045-r,z1+s,np.pi)
        a=(s-L)/r; return (-.045-r*np.cos(a),z0+r*np.sin(a),np.pi+a)
    T=[]
    for i in range(26): y,z,a=loop(i/26); T.append(box((0.0045*(-1)**i,y,z),(.005,.0105,.011),.0025,rx=-a+.0)); T.append(box((0.0045*(-1)**i,y+np.cos(a)*.012,z-np.sin(a)*.012),(.0045,.009,.0045),.002,rx=-a+.5))
    c=gun('chain'); c.add('t','steel',u(*T),.0042,1500); return m,c
def gutpunch():
    m=gun('gutpunch'); 
    m.add('body','iron',sub(u(box((0,.025,-.05),(.046,.058,.17),.016),box((0,.05,-.2),(.05,.032,.05),.012),k=.012),box((.05,.045,-.05),(.01,.018,.06),.004),*[box((-.05,.03,-.12+i*.04),(.009,.03,.008),.003,rx=.3) for i in range(4)]),.0055,1100)
    m.add('barrels','gun',u(mirror(cyl((.026,.055,-.43),.23,.0245,rd=.004)),box((0,.055,-.42),(.02,.008,.2),.004)),.005,600); m.add('bore','dark',mirror(cyl((.026,.055,-.658),.004,.0185)),.004,80); m.add('rings','brass',u(*[mirror(cyl((.026,.055,z),.01,.029,rd=.004)) for z in(-.62,-.4,-.25)]),.0045,500)
    m.add('tube','steel',cyl((0,.004,-.38),.2,.019)|cyl((0,.004,-.585),.012,.024),.005,220); m.add('pump','wood',disp(box((0,.0,-.40),(.034,.032,.085),.02),lambda p:.003*np.sin(p[:,2]*260)),.0055,500)
    m.add('stock','wood',u(cap((0,-.005,.1),(0,-.045,.22),.03,.036,sq=(.8,1,1)),box((0,-.055,.29),(.024,.062,.1),.02,rx=-.1),k=.04),.007,400); m.add('pad','rubber',box((0,-.067,.392),(.027,.07,.012),.008,rx=-.1),.006,90); m.add('grip','wood',grip(rx=.4),.005,300); m.add('guard','gun',guard(),.004,250)
    m.add('shells','red',u(*[cyl((-.056,.012,.03-i*.036),.03,.0125,ax=1,rd=.004) for i in range(5)]),.004,400); m.add('caps','brass',u(*[cyl((-.056,-.02,.03-i*.036),.009,.0135,ax=1,rd=.003) for i in range(5)]),.0035,300); m.add('strap','leather',box((-.05,.012,-.042),(.006,.011,.095),.003),.005,80)
    m.add('sight','gun',box((0,.088,-.63),(.005,.012,.008),.002)|box((0,.086,-.02),(.016,.01,.012),.003),.004,100); m.add('scr','steel',mirror(screws([(.047,.0,.07),(.047,.0,-.12),(.047,.06,.08)])),.003,160); return m
def longwatch():
    m=gun('longwatch'); m.add('body','green',sub(u(box((0,.015,-.08),(.032,.045,.24),.014),box((0,-.01,.12),(.028,.036,.12),.016),k=.02),box((.036,.03,-.03),(.008,.014,.06),.003)),.006,900)
    m.add('barrel','gun',cyl((0,.035,-.72),.42,.0155,r2=.021)|u(*[cyl((0,.035,-.45-i*.07),.012,.023,rd=.004) for i in range(4)]),.005,600)
    m.add('brake','steel',sub(box((0,.035,-1.17),(.024,.02,.055),.006),*[box((0,.035,-1.205+i*.032),(.05,.012,.008),.002) for i in range(3)],cyl((0,.035,-1.2),.1,.01)),.0042,500)
    m.add('scope','dark',u(cyl((0,.125,-.08),.13,.02),cyl((0,.125,-.23),.05,.027,r2=.022),cyl((0,.125,-.27),.02,.034,rd=.005),cyl((0,.125,.07),.04,.028,rd=.005),cyl((0,.15,-.06),.016,.012,ax=1),cyl((.02,.125,-.06),.016,.012,ax=0),k=.004),.005,900); m.add('glass','blue',cyl((0,.125,.1115),.002,.022)|cyl((0,.125,-.29),.002,.027),.004,80,tint=.6)
    m.add('mounts','steel',u(*[box((0,.085,z),(.014,.026,.012),.004) for z in(-.15,.0)])|rail(-.3,.05,.063),.0045,450); m.add('bolt','steel',cap((.03,.03,.03),(.075,.012,.045),.0065)|ell((.08,.01,.046),.013),.004,150)
    m.add('grip','wood',grip(),.005,300); m.add('guard','gun',guard(),.004,250); m.add('stock','wood',sub(u(box((0,-.02,.33),(.024,.048,.13),.018),box((0,.028,.30),(.02,.02,.08),.012),k=.02),box((0,-.03,.27),(.05,.018,.045),.014)),.006,500); m.add('pad','rubber',box((0,-.022,.465),(.026,.056,.012),.008),.006,90)
    m.add('mag','gun',box((0,-.055,-.12),(.018,.04,.045),.007),.005,120); m.add('fore','wood',box((0,.004,-.38),(.027,.027,.1),.015),.006,250); m.add('bipod','gun',mirror(cap((.018,-.012,-.47),(.03,-.02,-.29),.006)|ell((.03,-.02,-.285),.011)),.004,300)
    m.add('wrap','cloth2',u(*[tor((0,.035,-.60-i*.018),.022,.009,ax=2,rx=.15*(-1)**i) for i in range(5)]),.0045,450); return m
def sidearm():
    m=gun('sidearm'); m.add('slide','steel',sub(box((0,.045,-.10),(.022,.025,.145),.007),*[box((s*.024,.045,.0+i*.011),(.004,.02,.0025),.001) for i in range(4) for s in(-1,1)],box((.02,.055,-.10),(.01,.012,.03),.003),cyl((0,.047,-.24),.02,.011)),.0038,700)
    m.add('frame','gun',box((0,.008,-.09),(.019,.017,.13),.006)|guard(-.055,.0),.0042,400); m.add('grip','rubber',grip(rx=.22),.0045,280); m.add('comp','iron',sub(box((0,.035,-.262),(.023,.034,.022),.005),cyl((0,.047,-.27),.05,.012)),.004,200); m.add('sights','ember',box((0,.074,-.23),(.003,.005,.004),.001)|mirror(box((.008,.074,.03),(.003,.005,.004),.001)),.0025,90); return m
def hailstorm(n='hailstorm',c='yellow'):
    m=gun(n); m.add('body',c,sub(u(box((0,.0,-.04),(.075,.085,.17),.022),cyl((0,.0,-.22),.03,.10,rd=.01),k=.02),*[box((s*.078,.02,-.12+i*.045),(.014,.042,.011),.004) for i in range(5) for s in(-1,1)]),.0075,1200)
    m.add('motor','iron',cyl((0,.0,.17),.06,.062,rd=.012)|cyl((0,.0,.235),.014,.04)|tor((0,0,.15),.064,.008,ax=2),.0065,500); m.add('handle','gun',u(cap((0,.17,-.2),(0,.17,-.02),.0145),cap((0,.17,-.2),(0,.08,-.235),.012),cap((0,.17,-.02),(0,.08,.02),.012),k=.01),.006,450)
    m.add('grip','rubber',u(cap((0,-.05,.02),(0,-.15,.05),.021),k=.01)|guard(-.02,-.075),.005,350); m.add('drum','green',sub(cyl((.0,-.15,-.14),.075,.10,ax=0,rd=.014),mirror(cyl((.08,-.15,-.14),.012,.06,ax=0))),.0075,600); m.add('drumhub','steel',cyl((0,-.15,-.14),.078,.026,ax=0,sides=6),.006,120)
    m.add('belt','brass',u(*[cyl((.082,-.09+i*.022,-.10-.02*np.sin(i)),.026,.008,ax=2,rd=.003) for i in range(6)]),.005,400); m.add('scr','steel',mirror(screws([(.076,.06,.09),(.076,-.05,.09),(.076,.06,-.17)],.01)),.0045,160); m.add('glow','ember',mirror(box((.0765,-.045,-.04),(.003,.006,.07),.002)),.004,60)
    b=gun(n+'B'); b.add('tubes','gun',u(*[cyl((np.cos(a)*.056,np.sin(a)*.056,-.52),.29,.0175,rd=.004) for a in np.arange(6)/6*6.2832]),.0062,1100); b.add('bores','dark',u(*[cyl((np.cos(a)*.056,np.sin(a)*.056,-.808),.004,.012) for a in np.arange(6)/6*6.2832]),.004,150)
    b.add('rings','steel',u(*[sub(cyl((0,0,z),.013,.082,rd=.004),cyl((0,0,z),.05,.03)) for z in(-.76,-.55,-.34)]),.006,700); b.add('axle','iron',cyl((0,0,-.45),.2,.018),.006,100); return m,b
def skybreaker(n='skybreaker',c='green',w='yellow'):
    m=gun(n); m.add('tube',c,sub(u(cyl((0,.09,-.12),.5,.068,rd=.008),cyl((0,.09,-.58),.05,.084,rd=.012),cyl((0,.09,.42),.07,.07,r2=.10,rd=.01),k=.008),cyl((0,.09,-.62),.12,.058),cyl((0,.09,.5),.12,.06,r2=.09)),.008,1300)
    m.add('bands',w,u(*[tor((0,.09,z),.068,.0075,ax=2,sq=(1,1,2)) for z in(-.42,-.12,.22)]),.006,500); m.add('box','gun',sub(box((0,.0,-.08),(.036,.045,.13),.012),mirror(box((.04,0,-.08),(.01,.02,.06),.004))),.006,400); m.add('grip','rubber',grip(0,-.02),.005,280); m.add('fgrip','rubber',cap((0,-.02,-.3),(0,-.13,-.31),.02)|box((0,.01,-.3),(.024,.02,.03),.008),.006,220); m.add('guard','gun',guard(-.05,-.04),.0045,200)
    m.add('sight','dark',u(box((-.085,.16,-.14),(.026,.034,.06),.01),box((-.06,.12,-.14),(.03,.012,.02),.005)),.006,300); m.add('lens','ember',box((-.085,.165,-.078),(.018,.02,.003),.002),.004,40); m.add('pad','leather',box((0,.005,.16),(.045,.02,.07),.016),.007,150)
    m.add('rocket','red',u(cyl((0,.09,-.60),.05,.05,rd=.01),cap((0,.09,-.64),(0,.09,-.72),.048,.012)),.007,300); m.add('tip','steel',cap((0,.09,-.71),(0,.09,-.745),.015,.007),.005,60); return m
def foegun():
    m=gun('spitter'); m.add('body','rust',sub(u(box((0,.02,-.08),(.042,.06,.2),.012),cyl((0,.03,-.28),.05,.046,rd=.01),k=.014),*[box((s*.045,.03,-.16+i*.05),(.01,.034,.009),.003,rx=-.4) for i in range(4) for s in(-1,1)]),.006,900)
    m.add('barrel','iron',cyl((0,.035,-.5),.2,.017)|u(*[tor((0,.035,-.37-i*.04),.022,.0065,ax=2) for i in range(6)])|cyl((0,.035,-.70),.03,.028,r2=.02),.005,800); m.add('blade','blade',sub(box((0,-.02,-.60),(.005,.03,.13),.004,taper=0),box((0,-.075,-.72),(.03,.04,.1),.004,rx=.5)),.004,250)
    m.add('mag','brass',u(*[box((0,-.07-i*.028,-.13-i*.013-.004*i*i),(.022,.018,.035),.006,rx=-.2-i*.12) for i in range(5)]),.005,350); m.add('grip','bone',grip(),.005,280); m.add('stock','iron',cap((0,.0,.1),(0,-.03,.32),.016)|cap((0,-.05,.08),(0,-.075,.32),.012)|box((0,-.05,.335),(.018,.055,.014),.008),.0055,400); m.add('glow','ember',mirror(box((.043,.05,.04),(.003,.009,.045),.002)),.004,60); m.add('guard','iron',guard(),.0045,200); return m
def loot():
    R=[]; m=Model('lammo',aoR=.2,ground=0,seed=5)
    m.add('crate','green',sub(box((0,.2,0),(.40,.18,.25),.025),mirror(box((.42,.2,0),(.03,.07,.12),.01)),box((0,.31,0),(.5,.006,.4),.001)),.012,700); m.add('straps','iron',u(*[sub(box((x,.2,0),(.03,.19,.262),.012),box((x,.2,0),(.1,.176,.247),.01)) for x in(-.24,.24)]),.01,500); m.add('latch','steel',u(*[box((x,.31,s*.262),(.035,.04,.012),.006) for x in(-.24,.24) for s in(-1,1)]),.008,200)
    m.add('rounds','brass',u(*[cap((-.3+i*.055,.38,-.1+j*.1),(-.3+i*.055,.45,-.1+j*.1),.021,.021)|cap((-.3+i*.055,.45,-.1+j*.1),(-.3+i*.055,.50,-.1+j*.1),.017,.004) for i in range(12) for j in range(3)]),.011,1900); m.add('mark','ember',u(*[box((x,.18,s*.2505),(.018,.055,.004),.002) for x in(-.06,0,.06) for s in(-1,1)]),.007,200); R.append(m)
    m=Model('lfrag',aoR=.15,ground=0,seed=6)
    for i,(x,z,a) in enumerate(((-.2,.05,.2),(.2,.03,-.25),(0,-.13,0),(0,.2,.6))):
        q=rot(.12*(i-1),a,0); m.add('b%d'%i,'green',at(disp(ell((0,.16,0),(.10,.135,.10)),lambda p:.007*np.cos(np.arctan2(p[:,2],p[:,0])*8)*np.cos(p[:,1]*70),.02),(x,0,z),q),.009,500); m.add('c%d'%i,'steel',at(cyl((0,.31,0),.03,.034,ax=1)|box((.05,.27,0),(.012,.075,.014),.006,rz=.25)|tor((-.05,.33,0),.026,.005,ax=2),(x,0,z),q),.0065,260); m.add('g%d'%i,'ember',at(tor((0,.16,0),.104,.008,ax=1),(x,0,z),q),.007,140)
    m.add('strap','leather',sub(box((0,.14,.03),(.35,.03,.32),.05),box((0,.14,.03),(.325,.1,.295),.05)),.011,300); R.append(m)
    m=Model('larmor',aoR=.2,ground=0,seed=7); tor_=u(ell((0,.52,0),(.25,.30,.17)),box((0,.33,0),(.18,.14,.12),.08),k=.08); reg=sub(box((0,.5,0),(.4,.34,.4),.02),ell((0,.86,0),(.14,.14,.3)),mirror(ell((.31,.66,0),(.115,.17,.3))),k=.02)
    m.add('plate','armor',sub(inter(shell(tor_,.018),reg,k=.012),box((0,.45,-.2),(.006,.3,.2),.002)),.010,1500); m.add('rim','steel',inter(shell(tor_,.026),shell(reg,.012)),.010,900); m.add('lames','armor2',u(*[inter(shell(grow(tor_,.012*(i+1)),.01),box((0,.36-i*.075,0),(.4,.045,.4),.01),k=.008) for i in range(3)]),.010,900); m.add('core','blue',cyl((0,.6,-.19),.012,.042,rd=.006)|mirror(box((.1,.58,-.166),(.028,.007,.012),.003)),.007,200); m.add('ring','steel',tor((0,.6,-.187),.052,.011,ax=2),.007,200); m.add('stand','iron',cyl((0,.1,0),.1,.03,ax=1)|cyl((0,.02,0),.02,.2,ax=1,rd=.01),.012,250); R.append(m)
    m=Model('frag',aoR=.07,seed=8); m.add('b','green',disp(ell((0,0,0),(.06,.082,.06)),lambda p:.004*np.cos(np.arctan2(p[:,2],p[:,0])*8)*np.cos(p[:,1]*115),.01),.006,400); m.add('c','steel',cyl((0,.092,0),.018,.02,ax=1)|box((.03,.065,0),(.007,.045,.008),.004,rz=.25),.005,160); m.add('g','ember',tor((0,0,0),.0625,.006,ax=1),.0045,150); R.append(m)
    m=Model('rocket',aoR=.08,seed=9); m.add('b','red',u(cyl((0,0,0),.16,.05,rd=.01),cap((0,0,-.15),(0,0,-.29),.048,.01)),.007,350); m.add('f','iron',u(*[box((np.cos(a)*.06,np.sin(a)*.06,.12),(.05,.005,.05),.003,rz=a) for a in np.arange(4)*1.5708+.785])|cyl((0,0,.17),.03,.04,r2=.05),.006,300); m.add('n','brass',tor((0,0,-.1),.05,.007,ax=2),.006,120); R.append(m)
    m=Model('casing',aoR=.03,seed=2,grimeAmt=.1); m.add('b','brass',cyl((0,0,0),.03,.0085,ax=2,rd=.002),.004,60); R.append(m)
    m=Model('chunk',aoR=.3,seed=4); r=rough(box((0,0,0),(.42,.3,.36),.05,rz=.2),.09,3,7); m.add('b','stone',sub(r,half((.6,.7,.2),-.32+.64) if 0 else ell((.5,.45,0),.3)),.05,44); R.append(m); return R
ALL=dict(ripsaw=ripsaw,gutpunch=gutpunch,longwatch=longwatch,sidearm=sidearm,hailstorm=hailstorm,skybreaker=skybreaker,foegun=foegun,doom=lambda:hailstorm('doomspitter','red'),boomtube=lambda:skybreaker('boomtube','rust','bone'),loot=loot)
def run(k): r=ALL[k](); r=r if isinstance(r,(list,tuple)) else [r]; return [m.bake().__dict__ and strip(m) for m in r]
def strip(m): m.parts=[]; return m
if __name__=='__main__':
    from multiprocessing import Pool; import time; t=time.time()
    with Pool(4) as p: r=p.map(run,list(ALL),chunksize=1)
    pack([m for x in r for m in x],'../out/models/props.bin'); print(time.time()-t)
