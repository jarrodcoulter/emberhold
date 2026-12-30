from kit import *
# Bones: 0 hip 1 chest 2 head | 3 armL 4 foreL 5 handL | 6 armR 7 foreR 8 handR | 9 thighL 10 shinL 11 footL | 12 thighR 13 shinR 14 footR | 15 padL 16 padR
# Front is -z. Parts are modelled for the right side (+x) and mirrored. Arms hang in their own space at x+1 (group 1).
AX=1.0
def fist(m,mat,a=1.,claw=None,d=1):
    k=lambda x,y,z:(AX+x*a,.90+y*a,z*a)
    f=[box(k(.028,-.055,0),(.017*a,.046*a,.044*a),.014*a),cap((AX,.93,0),k(.018,-.03,0),.034*a,.03*a,sq=(.85,1,1.1))]
    for z in(-.034,-.0115,.0115,.034): f+=[u(cap(k(.022,-.098,z),k(-.02,-.108,z),.0128*a,.0122*a),cap(k(-.02,-.108,z),k(-.035,-.074,z),.012*a),cap(k(-.035,-.074,z),k(-.016,-.055,z),.0115*a,.010*a),k=.004*a)]
    f+=[u(cap(k(.02,-.03,-.03),k(-.012,-.048,-.052),.0165*a,.014*a),cap(k(-.012,-.048,-.052),k(-.036,-.07,-.046),.014*a,.011*a),k=.006*a)]
    m.add('fist',mat,u(*f,k=.007*a),.0052*a,900*d,8,1,True,5)
    if mat!='pale' : m.add('knuck','armor2' if mat=='glove' else 'iron',u(*[box(k(.02,-.104,z),(.014*a,.012*a,.0095*a),.004*a) for z in(-.034,-.0115,.0115,.034)],box(k(.05,-.055,0),(.006*a,.03*a,.034*a),.005*a),k=.002),.005*a,240*d,8,1,True,5)
def legs(m,w,th,cloth,plate,plate2,boot,d=1,flesh=None,greave=True):
    hx,kx=.105*w,.118*w; fold=lambda amp,s:(lambda p:amp*np.sin(p[:,1]*s+np.sin(p[:,0]*31)*1.2+p[:,2]*22)+vn(p,16)*amp*.8)
    leg=u(cap((hx,.92,.0),(kx,.52,-.005),.098*th,.07*th),cap((kx,.52,-.005),(kx+.004,.16,.02),.066*th,.047*th),ell((kx,.36,.03),(.06*th,.11,.062*th)),k=.03)
    m.add('leg',flesh or cloth,disp(leg,fold(.0045,58) if not flesh else (lambda p:-vn(p,14)*.003)),.0095,800*d,(13,12,.46,.58),0,True,(10,9,.46,.58))
    if plate:
        T=grow(cap((hx,.92,0),(kx,.52,-.005),.098*th,.07*th),.018); m.add('thigh',plate,inter(shell(T,.0095),box((hx+.03,.74,-.05),(.12*th,.125,.10),.03,rz=.05),k=.01),.0085,420*d,12,0,True,9)
        m.add('thigh2',plate2,inter(shell(grow(T,.012),.0085),box((hx+.05,.69,-.02),(.10*th,.05,.11),.018),k=.008),.0085,260*d,12,0,True,9)
        kn=u(ell((kx,.525,-.05*th),(.062*th,.075,.05*th)),box((kx,.525,-.078*th),(.03*th,.045,.02),.014,rx=.05),k=.02); m.add('knee',plate,kn,.0085,340*d,13,0,True,10)
    if greave:
        G=grow(u(cap((kx,.52,-.005),(kx+.004,.16,.02),.066*th,.047*th),ell((kx,.36,.03),(.06*th,.11,.062*th)),k=.03),.016); g=inter(shell(G,.0095),box((kx,.31,-.055),(.1*th,.145,.085),.03),k=.01); m.add('greave',plate,u(g,box((kx,.33,-.078*th),(.010,.11,.012),.006),k=.01),.0085,430*d,13,0,True,10)
        m.add('gstrap','leather',u(*[inter(shell(grow(G,.0),.008),box((kx,y,.03),(.12,.011,.13),.004)) for y in(.40,.25)]),.0075,300*d,13,0,True,10)
    ax_=kx+.004; b=u(box((ax_,.055,-.055),(.050*th**.5,.045,.125),.03),ell((ax_,.085,-.02),(.052*th**.5,.065,.085)),k=.03)
    m.add('boot',boot,b,.0085,420*d,14,0,True,11); m.add('shaft',boot,cap((ax_,.09,.018),(ax_,.22,.022),.058*th**.6,.063*th**.6),.009,220*d,(14,13,.09,.17),0,True,(11,10,.09,.17))
    m.add('sole','rubber',disp(box((ax_,.014,-.052),(.056*th**.5,.016,.137),.012),lambda p:.003*np.sign(np.sin(p[:,2]*150))*(p[:,1]<.012)),.0085,220*d,14,0,True,11)
    m.add('toe',plate2 or 'iron',inter(shell(grow(b,.008),.008),box((ax_,.07,-.16),(.08,.055,.058),.02),k=.008),.008,260*d,14,0,True,11)
def torso(w,dp=1.,belly=1.):
    return u(ell((0,1.36,.012),(.195*w,.205,.135*dp)),ell((0,1.13,-.0),(.155*w*belly,.17,.112*dp*belly)),ell((0,.985,0),(.165*w,.10,.125*dp)),cap((-.17*w,1.465,.01),(.17*w,1.465,.01),.078),cap((0,1.47,.015),(0,1.62,.0),.068),k=.06)
def arm(m,a,upper,fore,plate,plate2,d=1,pads=3,padr=.125,vamb=True,cop=True,flesh=False):
    up=u(cap((AX,1.46,0),(AX,1.17,0),.066*a,.052*a),ell((AX,1.33,-.018),(.058*a,.085,.062*a)),ell((AX,1.40,.0),(.074*a,.08,.074*a)),k=.03); fo=u(cap((AX,1.17,0),(AX,.92,0),.052*a,.035*a),ell((AX+.004,1.09,.0),(.057*a,.09,.055*a)),k=.03)
    A=u(up,fo,k=.025); f=(lambda p:.0035*np.sin(p[:,1]*85+np.sin(p[:,0]*40)*1.3+p[:,2]*25)) if not flesh else (lambda p:-vn(p,17)*.0035-np.maximum(0,.0025-np.abs(vn(p+3,11))*.02)*1.6)
    m.add('arm',upper,disp(A,f),.008,850*d,(7,6,1.11,1.23),1,True,(4,3,1.11,1.23))
    if vamb: V_=grow(fo,.016); m.add('vamb',plate,u(sub(inter(shell(V_,.009),box((AX,1.03,0),(.12*a,.085,.12*a),.02),k=.01),box((AX-.06*a,1.03,.0),(.03,.2,.012),.003)),inter(shell(grow(V_,.01),.008),box((AX+.04*a,1.07,0),(.05*a,.05,.06*a),.014),k=.008)),.0075,520*d,7,1,True,4)
    m.add('cuff','leather' if upper!='pale' else 'hide',cyl((AX,.915,0),.03,.043*a,ax=1,rd=.012,r2=.052*a),.0075,170*d,7,1,True,4)
    if cop: m.add('cop',plate2,u(ell((AX,1.17,.03*a),(.05*a,.055,.045*a)),tor((AX,1.17,0),.052*a,.011,ax=1),k=.01),.008,260*d,7,1,True,4)
def pads(m,r,plate,trim,n=3,d=1,bones=(16,15),sym=True,rivet=True,y=1.475,out=.02):
    c=(AX+out,y,0); 
    for i in range(n):
        R=r*(1+.045*(n-1-i)); dome=ell((c[0]-.012*i,c[1]-.052*i,0),(R*1.02,R*.95,R*1.12)); top=c[1]+R*.15-.055*i
        p=inter(shell(dome,.0095),half((-.35,-1,0),-(top-.02)+(-.35*AX)+0),half((-1,-.15,0),-(AX-.055)-.15*c[1]),k=.012)
        m.add('pad%d'%i,plate,p,.0085,620*d if i==0 else 380*d,bones[0],1,sym,bones[1])
        e=inter(shell(grow(dome,.004),.0135),shell(half((-.35,-1,0),-(top-.02)+(-.35*AX)),.009),half((-1,-.15,0),-(AX-.055)-.15*c[1]),k=.004); m.add('trim%d'%i,trim,e,.0075,300*d,bones[0],1,sym,bones[1])
    if rivet: m.add('riv',trim,u(*[ell((c[0]+R*1.0*np.cos(a)*np.sin(b),c[1]+R*.98*np.cos(b),R*1.12*np.sin(a)*np.sin(b)),.011) for b in(1.0,) for a in np.linspace(-1.2,1.2,5)]),.006,260*d,bones[0],1,sym,bones[1])
def belt(m,w,dp,d=1,mat='leather',buckle='steel'):
    T=grow(u(ell((0,1.13,0),(.155*w,.17,.112*dp)),ell((0,.985,0),(.165*w,.10,.125*dp)),k=.06),.014); m.add('belt',mat,inter(shell(T,.012),box((0,1.035,0),(.4,.026,.4),.004),k=.004),.008,420*d,0); m.add('buckle',buckle,sub(box((0,1.035,-.125*dp-.018),(.042,.034,.013),.008),box((0,1.035,-.125*dp-.032),(.026,.018,.008),.004)),.006,160*d,0); return T
def helmhero(m):
    h=u(ell((0,1.725,.0),(.108,.122,.130)),box((0,1.655,-.028),(.078,.062,.088),.04),k=.035); H=grow(h,.012)
    m.add('hood','cloth',grow(h,.0),.009,500,2)
    face=box((0,1.70,-.13),(.085,.017,.06),.008); sh=sub(H,face,box((0,1.60,-.02),(.2,.03,.3),.01),k=.008); m.add('helm','armor',sh,.0062,1900,2)
    m.add('visor','blue',inter(grow(h,.004),box((0,1.70,-.12),(.078,.0125,.05),.006)),.005,220,2); m.add('visorb','dark',inter(grow(h,.001),box((0,1.70,-.12),(.095,.022,.07),.006)),.006,200,2)
    m.add('crest','armor2',inter(shell(grow(H,.012),.013),box((0,1.80,.02),(.017,.12,.17),.008),k=.006),.0065,420,2); m.add('brow','armor2',inter(shell(grow(H,.008),.009),box((0,1.742,-.08),(.12,.017,.08),.006),k=.005),.0065,380,2)
    m.add('ear','steel',cyl((.118,1.70,.01),.014,.036,ax=0,rd=.006)|cyl((.13,1.70,.01),.008,.02,ax=0,rd=.004),.006,240,2,0,True,2); m.add('mask','gun',sub(u(box((0,1.635,-.118),(.034,.034,.024),.014),mirror(cyl((.045,1.628,-.105),.028,.022,ax=2,rd=.006,ry=-.5)),k=.01),*[box((0,1.65-i*.013,-.147),(.022,.0035,.012),.001) for i in range(3)]),.0055,600,2)
    m.add('nape','armor2',u(*[inter(shell(grow(h,.018+i*.01),.007),box((0,1.655-i*.03,.10),(.11,.022,.08),.01),k=.006) for i in range(2)]),.0065,420,2); m.add('antenna','dark',cap((.128,1.71,.02),(.136,1.90,.05),.0042,.0028),.004,80,2)
def hero():
    m=Model('hero',aoR=.16,seed=1); w,dp=1.16,1.12; T=torso(w,dp); m.add('under','cloth',disp(T,lambda p:.004*np.sin(p[:,1]*70+p[:,0]*15)),.011,900,(0,1,1.02,1.22))
    G=grow(T,.022); hole=(ell((0,1.60,-.01),(.115,.12,.16)),mirror(ell((.285*w,1.41,0),(.095,.16,.25)))); chest=sub(inter(shell(G,.012),box((0,1.37,0),(.5,.165,.5),.02),k=.014),*hole,k=.014)
    pec=mirror(inter(shell(grow(G,.012),.013),box((.098*w,1.40,-.12),(.083*w,.082,.12),.03,rz=-.10),k=.012)); m.add('chest','armor',chest,.0085,1700,1); m.add('pecs','armor',pec,.008,900,1)
    m.add('sternum','armor2',inter(shell(grow(G,.02),.014),box((0,1.36,-.12),(.022,.14,.14),.01),k=.008),.0075,300,1); m.add('core','blue',box((0,1.40,-.198),(.008,.045,.008),.004),.005,80,1); m.add('coreb','dark',box((0,1.40,-.193),(.016,.056,.010),.006),.0055,120,1)
    m.add('abs','armor2',u(*[inter(shell(grow(T,.018+.006*i),.0095),box((0,1.205-i*.06,-.09),(.115*w,.034,.12),.014),k=.008) for i in range(3)]),.0085,800,(0,1,1.02,1.22)); m.add('gorget','armor2',inter(shell(ell((0,1.50,.005),(.15,.13,.145)),.012),box((0,1.545,0),(.3,.04,.3),.012),half((0,1,-.25),1.57),k=.01),.0085,520,1)
    m.add('scarf','scarf',u(disp(tor((0,1.545,.01),.098,.036,ax=1,sq=(1.05,1,1.1),rx=.12),lambda p:.008*np.sin(np.arctan2(p[:,2],p[:,0])*9+p[:,1]*50)),k=.01),.009,800,1)
    m.add('tail','scarf',disp(box((-.115,1.33,.232),(.045,.20,.010),.008,rz=.12,taper=-.25),lambda p:.013*np.sin(p[:,0]*70+p[:,1]*6)+np.maximum(0,(1.21-p[:,1]))*.5*(vn(p*np.array([1,0,0],np.float32),50)>.3)*.2,.03),.008,500,1)
    # back unit
    m.add('pack','pack' if 0 else 'armor2',sub(u(box((0,1.345,.215),(.115,.155,.062),.03),box((0,1.23,.225),(.125,.045,.062),.02),k=.012),mirror(box((.052,1.365,.285),(.024,.085,.022),.01)),box((0,1.365,.283),(.013,.1,.012),.005)),.0075,1200,1)
    m.add('vent','blue',mirror(u(*[box((.052,1.31+i*.0275,.277),(.019,.0075,.005),.002) for i in range(5)])),.0045,320,1); m.add('ventb','dark',mirror(box((.052,1.365,.268),(.026,.087,.005),.003)),.007,80,1)
    m.add('tanks','gun',mirror(u(cap((.148,1.26,.205),(.148,1.43,.205),.037),cyl((.148,1.345,.205),.012,.042,ax=1),cyl((.148,1.48,.205),.018,.017,ax=1),k=.004)),.0075,800,1); m.add('hose','rubber',mirror(u(cap((.148,1.49,.205),(.13,1.545,.16),.011),cap((.13,1.545,.16),(.09,1.545,.09),.011))),.0065,360,1)
    m.add('roll','cloth2',disp(cyl((0,1.525,.215),.165,.048,ax=0,rd=.02),lambda p:.004*np.sin(np.arctan2(p[:,1]-1.525,p[:,2]-.215)*3+np.hypot(p[:,1]-1.525,p[:,2]-.215)*260)+.003*np.sin(p[:,0]*60)),.009,700,1); m.add('rolls','leather',mirror(sub(cyl((.09,1.525,.215),.012,.053,ax=0,rd=.003),cyl((.09,1.525,.215),.05,.044,ax=0))),.0065,320,1)
    m.add('straps','leather',mirror(inter(shell(grow(G,.01),.009),box((.115*w,1.40,0),(.022,.2,.4),.005),k=.004)),.0085,520,1)
    belt(m,w,dp); m.add('pouch','leather',mirror(u(box((.165*w,1.0,-.075),(.036,.05,.032),.014,ry=-.7),box((.165*w,1.03,-.078),(.039,.018,.036),.01,ry=-.7),k=.003))|mirror(u(box((.10*w,1.0,.165),(.042,.052,.03),.014),box((.10*w,1.032,.168),(.045,.018,.033),.01),k=.003)),.0075,900,0); m.add('kit','green',ell((-.205,1.0,.03),(.04,.05,.04))|ell((-.2,1.0,-.03),(.04,.05,.04)),.008,300,0)
    m.add('tasset','armor',inter(shell(grow(T,.035),.0095),box((.165*w,.925,.0),(.055*w,.085,.11),.024),k=.01),.0085,420,12,0,True,9); m.add('flap','cloth2',disp(box((0,.86,.135),(.10,.125,.008),.007,rx=.06),lambda p:.007*np.sin(p[:,0]*75),.02),.009,360,0)
    m.add('holster','leather',box((.215*w,.77,.02),(.022,.085,.045),.014),.009,180,12)
    legs(m,w,1.12,'cloth','armor','armor2','leather'); arm(m,1.14,'cloth','glove','armor','armor2'); pads(m,.118,'armor','armor2',3,out=.002); fist(m,'glove',1.12); helmhero(m)
    return m
def face(m,c=(0,1.70,0),s=1.,skin='pale',eye='eye',helmet=None,d=1,jaw=1.,teeth=True):
    k=lambda x,y,z:(c[0]+x*s,c[1]+y*s,c[2]+z*s); E=lambda x,y,z,a,b,e,**q:ell(k(x,y,z),(a*s,b*s,e*s),**q)
    sk=u(E(0,.045,.012,.095,.105,.115),E(0,-.055,-.035,.066*jaw,.062*jaw,.07),box(k(0,-.082,-.052),(.052*s*jaw,.026*s,.045*s),.02*s),k=.045*s)
    sk=u(sk,box(k(0,.030,-.098),(.066*s,.013*s,.022*s),.01*s,rx=.25),mirror(E(.056,-.012,-.078,.026,.02,.03)),k=.02*s)
    sk=sub(sk,mirror(E(.036,.006,-.115,.021,.015,.028)),k=.012*s); sk=sub(sk,mirror(E(.009,-.025,-.115,.006,.013,.02)),box(k(0,-.064,-.115),(.045*s*jaw,.0165*s,.035*s),.012*s),k=.006*s)
    m.add('face',skin,disp(sk,lambda p:-vn(p,22/s)*.0035*s-np.abs(vn(p+9,9/s))*.004*s+.002*s),.0062*s,1500*d,2); m.add('mouth','mouth',E(0,-.064,-.085,.046*jaw,.022,.035),.007*s,120,2); m.add('eyes',eye,mirror(E(.036,.004,-.098,.0135,.0085,.012)),.0042*s,130,2)
    if teeth: m.add('teeth','bone',u(*[cap(k(x,-.064+q*.021,-.108+abs(x)*.5),k(x,-.064+q*.004,-.114+abs(x)*.5),.0056*s,.003*s) for x in np.linspace(-.036,.036,7)*jaw for q in(-1,1)]),.0036*s,420*d,2)
    m.add('ears',skin,mirror(E(.096,-.0,.02,.01,.028,.02,ry=.4)),.006*s,90,2); return k,sk
def spikes(pts,r=.02): return u(*[cap(a,b,r,.003) for a,b in pts])
def rifler():
    m=Model('foe1',seed=11,grimeAmt=.45); w,dp=1.02,1.0; T=torso(w,dp); m.add('body','pale',disp(T,lambda p:-vn(p,13)*.006-.006*np.maximum(0,np.sin(p[:,1]*75))*(np.abs(p[:,0])>.03)*(p[:,1]>1.18)*(p[:,1]<1.4)),.011,1000,(0,1,1.02,1.22))
    G=grow(T,.018); m.add('vest','hide',sub(inter(shell(G,.011),box((0,1.33,0),(.5,.19,.5),.02),k=.012),ell((0,1.60,0),(.12,.13,.2)),mirror(ell((.27,1.42,0),(.09,.17,.25))),box((0,1.3,-.2),(.012,.3,.1),.004),k=.012),.0095,1000,(0,1,1.02,1.22))
    m.add('plate','rust',sub(inter(shell(grow(G,.018),.011),box((.02,1.385,-.12),(.135,.09,.12),.025,rz=.06),k=.012),box((.06,1.4,-.2),(.004,.1,.1),.002)),.0085,620,1); m.add('plate2','iron',inter(shell(grow(G,.016),.011),box((0,1.40,.12),(.12,.12,.12),.03),k=.012),.009,420,1); m.add('spine','iron',spikes([((0,1.24+i*.07,.165),(0,1.27+i*.075,.225),) for i in range(4)],.017),.007,300,1)
    m.add('chainb','iron',u(*[tor((-.15+i*.03,1.47-i*.032,-.168-.012*np.sin(i/10*3.1)),.015,.0048,ax=2 if i%2 else 0) for i in range(11)]),.0052,1100,1); belt(m,w,dp,mat='hide',buckle='iron'); m.add('mags','leather',u(*[box((x,1.0,-.145),(.026,.045,.022),.009) for x in(-.1,-.04,.04,.1)]),.008,400,0)
    m.add('cloth','cloth2',disp(box((0,.86,-.125),(.085,.135,.008),.007,rx=-.05),lambda p:.008*np.sin(p[:,0]*70+p[:,1]*9)+np.maximum(0,.79-p[:,1])*.6*(vn(p*np.array([1,0,0],np.float32),42)>.1),.03)|disp(box((0,.88,.13),(.1,.12,.008),.007,rx=.05),lambda p:.008*np.sin(p[:,0]*60),.03),.009,560,0)
    legs(m,w,1.0,'cloth2','rust','iron','hide',.75); arm(m,1.02,'pale','glove','iron','rust',.8,flesh=True,cop=False); m.add('wrap','cloth2',u(*[tor((AX,1.30-i*.022,0),.062,.010,ax=1,rx=.2*(-1)**i) for i in range(5)]),.0065,520,6,1,True,3); fist(m,'pale',1.05,d=.7)
    pads(m,.128,'rust','iron',2,.75,sym=False); m.add('spk','iron',spikes([((AX+.07+.03*np.cos(a),1.56,.09*np.sin(a)),(AX+.13+.05*np.cos(a),1.655,.13*np.sin(a))) for a in(-1.2,0,1.2)],.019),.007,240,16,1)
    k,sk=face(m,(0,1.705,-.005),1.,d=.75); H=grow(sk,.012); m.add('helm','iron',sub(inter(shell(ell((0,1.755,.012),(.113,.118,.132)),.011),half((0,-1,-.35),-1.72),k=.008),k=.004),.0075,750,2); m.add('brim','rust',inter(shell(ell((0,1.755,.012),(.12,.125,.14)),.013),box((0,1.745,-.03),(.2,.015,.2),.006,rx=-.12),k=.005),.007,420,2); m.add('ridge','rust',box((0,1.862,.015),(.012,.022,.10),.006,rx=.02),.007,120,2); m.add('neckg','hide',inter(shell(ell((0,1.70,.02),(.115,.14,.125)),.009),box((0,1.63,.09),(.12,.055,.085),.02),k=.008),.008,240,2); return m
def breaker():
    m=Model('foe3',seed=23,grimeAmt=.45); w,dp=1.24,1.18; T=torso(w,dp,1.04); m.add('under','hide',disp(T,lambda p:-vn(p,15)*.006),.012,700,(0,1,1.02,1.22)); G=grow(T,.024)
    hole=(ell((0,1.61,0),(.115,.12,.17)),mirror(ell((.30*w,1.41,0),(.095,.16,.25)))); m.add('cuir','black',sub(inter(shell(G,.013),box((0,1.35,0),(.5,.185,.5),.02),k=.014),*hole,k=.014),.0095,1200,1)
    m.add('bands','red',u(*[inter(shell(grow(G,.012),.011),box((0,1.445-i*.105,0),(.5,.026,.5),.006),half((0,0,1),.02),k=.006) for i in range(3)]),.0085,900,1); m.add('riv','steel',mirror(u(*[ell((x*w,1.445-i*.105,-np.sqrt(max(0,1-(x/.235)**2))*.172*dp-.028),.0095) for i in range(2) for x in(.05,.11)])),.006,260,1)
    m.add('abs','iron',u(*[inter(shell(grow(T,.02+.007*i),.010),box((0,1.175-i*.055,0),(.4,.032,.4),.012),k=.008) for i in range(3)]),.0095,900,(0,1,1.02,1.22)); m.add('gorg','black',inter(shell(ell((0,1.50,.005),(.17,.17,.165)),.013),box((0,1.58,0),(.3,.045,.3),.012),half((0,1,-.4),1.63),k=.01),.009,480,1)
    m.add('stack','iron',mirror(cyl((.075,1.50,.215),.15,.028,ax=1,rd=.008)|cyl((.075,1.655,.215),.02,.034,ax=1,rd=.005)|cyl((.075,1.40,.20),.05,.04,ax=1,rd=.01)),.008,560,1); m.add('stackg','ember',mirror(cyl((.075,1.676,.215),.003,.024,ax=1,rd=.001)),.005,60,1); m.add('bandol','leather',inter(shell(grow(G,.018),.012),box((0,1.33,-.1),(.4,.03,.2),.008,rz=.75),k=.004),.0085,300,1)
    m.add('shells','brass',u(*[cap((-.13+i*.045,1.235+i*.042,-.215+.0*i),(-.155+i*.045,1.27+i*.042,-.215),.013) for i in range(6)]),.006,420,1)
    belt(m,w,dp,mat='hide',buckle='red'); m.add('tass','black',inter(shell(grow(T,.04),.011),box((.12*w,.90,0),(.10*w,.115,.4),.03),k=.012),.010,520,12,0,True,9); m.add('tasst','red',inter(shell(grow(T,.045),.011),box((.12*w,.80,0),(.10*w,.014,.4),.006),k=.005),.0085,240,12,0,True,9)
    legs(m,w,1.2,'hide','black','red','hide',.75); arm(m,1.22,'hide','glove','black','iron',.8); pads(m,.15,'black','red',3,.75); fist(m,'glove',1.2,d=.65)
    k,sk=face(m,(0,1.71,-.005),.98,d=.35); h=u(ell((0,1.735,.0),(.116,.128,.138)),box((0,1.645,-.04),(.088,.075,.095),.035),k=.03)
    m.add('helm','black',sub(shell(h,.013),mirror(box((.04,1.712,-.13),(.024,.0095,.06),.004,rz=.16)),box((0,1.55,.0),(.2,.03,.3),.01),*[box((x,1.63,-.15),(.0045,.034,.05),.002) for x in(-.034,-.017,0,.017,.034)]),.0068,1500,2); m.add('cross','red',u(inter(shell(grow(h,.018),.009),box((0,1.76,-.1),(.014,.1,.16),.005)),inter(shell(grow(h,.018),.009),box((0,1.742,-.1),(.12,.012,.10),.005)),k=.004),.0068,520,2); m.add('eyes2','eye',mirror(box((.04,1.712,-.118),(.022,.0075,.008),.003,rz=.16)),.0045,90,2); return m
def bruiser():
    m=Model('foe4',seed=31,grimeAmt=.45); w,dp=1.36,1.42; T=u(torso(w,dp,1.16),ell((0,1.14,-.045),(.21,.17,.165)),mirror(ell((.105,1.385,-.105),(.105,.075,.075))),cap((-.2,1.50,.04),(.2,1.50,.04),.10),k=.05)
    m.add('body','pale2',disp(T,lambda p:-vn(p,11)*.007-np.maximum(0,.003-np.abs(vn(p+5,7))*.018)*1.5),.0125,1500,(0,1,1.0,1.2)); m.add('sores','sore',u(*[ell(c,r) for c,r in(((.12,1.12,-.205),.035),((.02,1.05,-.215),.028),((-.13,1.40,-.172),.03),((-.17,1.2,-.14),.032))]),.009,300,1)
    G=grow(T,.02); m.add('harness','leather',u(mirror(inter(shell(G,.013),box((.115*w,1.36,0),(.034,.25,.5),.006,rz=-.08),k=.005)),inter(shell(G,.0135),box((0,1.30,0),(.5,.03,.5),.006),k=.005),k=.004),.010,1100,1); m.add('ringc','iron',tor((0,1.30,-.232),.045,.012,ax=2)|spikes([((0,1.30,-.235),(0,1.30,-.30))],.02),.0075,300,1)
    m.add('boiler','iron',u(cyl((0,1.36,.255),.17,.105,ax=0,rd=.03),cyl((-.10,1.36,.255),.012,.115,ax=0,rd=.004),cyl((.10,1.36,.255),.012,.115,ax=0,rd=.004),cyl((-.09,1.55,.27),.12,.026,ax=1),cyl((-.09,1.675,.27),.018,.034,ax=1),k=.006),.0105,900,1); m.add('grate','ember',u(*[box((-.05+i*.034,1.35,.362),(.009,.045,.006),.002) for i in range(4)]),.006,160,1); m.add('grateb','dark',box((0,1.35,.355),(.075,.058,.012),.006),.009,90,1)
    m.add('rock','rust',mirror(cap((.215,1.24,.25),(.215,1.44,.25),.034)|cap((.215,1.44,.25),(.215,1.51,.25),.032,.008)),.0085,420,1); belt(m,w*1.12,dp*1.12,mat='hide',buckle='iron'); m.add('skull','bone',sub(u(ell((.0,1.02,-.205),(.045,.045,.04)),box((0,.985,-.212),(.026,.025,.025),.012),k=.015),mirror(ell((.017,1.018,-.24),(.012,.012,.02))),k=.004),.006,360,0)
    m.add('kilt','hide',disp(sub(shell(cyl((0,.80,0),.20,.215*1.0,ax=1,r2=.20),.011),box((0,.75,-.0),(.05,.3,.5),.01)),lambda p:.010*np.sin(np.arctan2(p[:,2],p[:,0])*15)+np.maximum(0,.68-p[:,1])*.5*(vn(p*np.array([1,0,1],np.float32),20)>.2),.03),.012,900,0)
    legs(m,w,1.36,'hide','rust','iron','hide',.75); arm(m,1.55,'pale2','glove','rust','iron',.9,flesh=True); pads(m,.165,'rust','iron',2,.8,out=.035); m.add('spk','bone',spikes([((AX+.12+.02*np.cos(a),1.56,.11*np.sin(a)),(AX+.20,1.69,.17*np.sin(a))) for a in(-1.1,0,1.1)],.024),.0085,300,16,1,True,15); fist(m,'pale',1.5,d=.65)
    k,sk=face(m,(0,1.705,-.06),.98,'pale2','eyeY',d=.8,jaw=1.22); m.add('tusk','bone',mirror(cap((.05,1.625,-.155),(.062,1.68,-.19),.012,.003)),.005,140,2); m.add('jawp','iron',sub(inter(shell(grow(sk,.012),.011),box((0,1.62,-.09),(.13,.036,.14),.014),k=.008),box((0,1.655,-.2),(.05,.02,.06),.008)),.0075,480,2); m.add('cap','rust',inter(shell(ell((0,1.76,-.045),(.112,.112,.128)),.011),half((0,-1,-.15),-1.752),k=.008),.008,420,2); m.add('bolts','steel',mirror(cyl((.112,1.72,-.03),.022,.018,ax=0,sides=6)),.006,120,2); return m
def warlord():
    m=Model('foe5',seed=41,grimeAmt=.4); w,dp=1.34,1.30; T=u(torso(w,dp,1.02),cap((-.2,1.50,.03),(.2,1.50,.03),.09),k=.05); m.add('under','black',T,.0125,700,(0,1,1.02,1.22)); G=grow(T,.026); hole=(ell((0,1.63,-.02),(.12,.12,.18)),mirror(ell((.33*w,1.41,0),(.10,.16,.25))))
    m.add('cuir','red',sub(inter(shell(G,.014),box((0,1.35,0),(.5,.19,.5),.02),k=.014),*hole,k=.014),.0095,1500,1); m.add('ribs','bone',mirror(u(*[inter(shell(grow(G,.012),.0125),box((.10,1.40-i*.062,-.15),(.105-.012*i,.0125,.16),.008,rz=.22),k=.008) for i in range(4)],k=.003)),.0078,1500,1); m.add('stern','brass',inter(shell(grow(G,.02),.014),box((0,1.33,-.15),(.018,.17,.16),.008,taper=.3),k=.006),.0085,360,1); m.add('heart','ember',ell((0,1.44,-.228),(.026,.034,.018)),.006,160,1); m.add('heartb','brass',tor((0,1.44,-.222),.04,.012,ax=2,sq=(1,1.2,1)),.0065,300,1)
    m.add('abs','black',u(*[inter(shell(grow(T,.022+.007*i),.0105),box((0,1.18-i*.055,0),(.4,.032,.4),.012),k=.008) for i in range(3)]),.0095,900,(0,1,1.02,1.22)); m.add('gorg','red',inter(shell(ell((0,1.52,.02),(.20,.19,.19)),.014),box((0,1.63,0),(.3,.05,.3),.012),half((0,1,-.55),1.665),k=.01),.0095,620,1)
    m.add('cape','cloth',disp(box((0,1.02,.235),(.26,.50,.011),.009,rx=.09,taper=-.12),lambda p:.022*np.sin(p[:,0]*38+p[:,1]*2)*np.clip(1.6-p[:,1],.2,1)+np.maximum(0,.66-p[:,1])*.55*(vn(p*np.array([1,0,0],np.float32),26)>.0),.05),.0125,1500,(0,1,.95,1.35),tint=1.2); m.add('capet','red',mirror(ell((.19,1.50,.17),(.06,.05,.045))),.010,260,1)
    m.add('spine','bone',spikes([((0,1.28+i*.085,.225),(0,1.33+i*.095,.33-.01*i)) for i in range(4)],.026),.009,360,1)
    belt(m,w,dp,mat='leather',buckle='brass'); 
    for i,x in enumerate((-.13,0,.13)): m.add('sk%d'%i,'bone',sub(u(ell((x,.985,-.195+abs(x)*.25),(.04,.042,.038)),box((x,.952,-.202+abs(x)*.25),(.022,.024,.022),.011),k=.014),*[ell((x+s*.015,.984,-.228+abs(x)*.25),(.011,.011,.018)) for s in(-1,1)],k=.004),.0062,260,0)
    m.add('tass','red',inter(shell(grow(T,.045),.012),box((.135*w,.885,0),(.10*w,.13,.4),.035),k=.012),.010,620,12,0,True,9); m.add('tasst','brass',inter(shell(grow(T,.05),.012),box((.135*w,.77,0),(.095*w,.014,.4),.006),k=.005),.0085,300,12,0,True,9)
    legs(m,w,1.3,'black','red','black','black',.8); arm(m,1.36,'black','glove','red','black',.9); pads(m,.175,'red','brass',3,.85,out=.03); fist(m,'glove',1.34,d=.7)
    m.add('spk','bone',spikes([((AX+.12,1.58,z),(AX+.215-abs(z)*.3,1.76-abs(z)*.4,z*1.7)) for z in(-.12,-.045,.045,.12)],.026),.009,420,16,1,True,15)
    k,sk=face(m,(0,1.715,-.02),1.0,'bone','eyeY',d=.8,jaw=1.1); h=ell((0,1.765,-.005),(.122,.122,.142)); m.add('helm','red',u(inter(shell(h,.013),half((0,-1,-.28),-1.725),k=.008),box((0,1.725,-.148),(.012,.06,.014),.006),k=.012),.0075,900,2); m.add('hband','brass',inter(shell(grow(h,.01),.012),box((0,1.768,-.0),(.2,.015,.2),.006,rx=-.14),k=.005),.0075,460,2)
    m.add('horn','bone',mirror(u(cap((.105,1.79,.0),(.205,1.845,-.02),.036,.028),cap((.205,1.845,-.02),(.245,1.93,-.07),.028,.019),cap((.245,1.93,-.07),(.225,2.02,-.13),.019,.004),k=.012)),.0085,700,2); m.add('hornb','brass',mirror(tor((.125,1.80,-.002),.036,.010,ax=0,rz=.5)),.007,240,2); m.add('cheek','red',mirror(inter(shell(grow(sk,.014),.011),box((.085,1.665,-.03),(.04,.07,.055),.02,rx=.2),k=.008)),.0075,420,2); return m
def skitter():
    # A hound-sized burrower. Bones as above: "arms" are the front legs, bound upright under the body.
    m=Model('foe2',seed=51,grimeAmt=.45); hip,ch,hd=(0,.60,.36),(0,.64,-.18),(0,.66,-.44)
    B=u(ell((0,.63,-.16),(.17,.17,.24)),ell((0,.61,.12),(.115,.12,.22)),ell((0,.61,.34),(.135,.13,.16)),cap((0,.66,-.3),(0,.68,-.48),.095,.08),k=.09)
    m.add('body','pale2',disp(B,lambda p:-vn(p,14)*.006-.007*np.maximum(0,np.sin(p[:,2]*70))*(np.abs(p[:,0])>.05)*(p[:,2]>-.2)*(p[:,2]<.2)),.0105,1500,1)
    G=grow(B,.012); m.add('scutes','black',u(*[inter(shell(grow(G,.004+.006*(i%2)),.0105),box((0,.80-.012*abs(i-2),-.32+i*.135),(.125-.008*abs(i-2),.12,.082),.03,rx=.12),k=.012) for i in range(6)]),.009,1500,1); m.add('spines','bone',spikes([((0,.785-.004*i,-.34+i*.125),(0,.90-.012*i,-.27+i*.135)) for i in range(6)],.022),.0075,420,1); m.add('collar','iron',tor((0,.675,-.40),.105,.018,ax=2,rx=-.1),.008,260,1); m.add('colsp','iron',spikes([((np.cos(a)*.115,.675+np.sin(a)*.115,-.40),(np.cos(a)*.175,.675+np.sin(a)*.175,-.41)) for a in np.arange(8)/8*6.283],.014),.006,360,1)
    m.add('glows','ember',mirror(u(*[ell((.135-.01*abs(i-1),.60,-.12+i*.11),(.012,.022,.03)) for i in range(3)])),.0065,240,1)
    H=u(ell((0,.69,-.53),(.092,.085,.12)),box((0,.665,-.66),(.052,.034,.09),.024),box((0,.72,-.60),(.06,.014,.05),.01,rx=.35),k=.035); H=sub(H,mirror(ell((.05,.715,-.625),(.02,.014,.022))),k=.01); m.add('head','pale2',disp(H,lambda p:-vn(p,20)*.004),.007,1000,2)
    m.add('jaw','sore',u(cap((0,.60,-.54),(0,.60,-.71),.036,.026,sq=(1.3,.7,1)),k=.01),.0075,260,2); m.add('eyes','eye',mirror(ell((.05,.713,-.622),(.013,.009,.014)))|mirror(ell((.032,.735,-.652),(.007,.006,.008))),.0045,200,2); m.add('mask','iron',inter(shell(grow(H,.009),.0095),box((0,.80,-.54),(.085,.085,.11),.02),half((0,-1,0),-.725),k=.008),.007,420,2)
    m.add('fangs','bone',u(*[cap((s*(.036-.0*i),.655,-.60-i*.032),(s*.036,.615,-.605-i*.033),.0085,.002) for i in range(4) for s in(-1,1)],*[cap((s*.03,.612,-.61-i*.032),(s*.031,.645,-.613-i*.033),.0075,.002) for i in range(3) for s in(-1,1)],*[cap((s*.018,.655,-.735),(s*.018,.60,-.742),.009,.002) for s in(-1,1)]),.0046,700,2)
    # front leg (arm bones 6,7,8) at x=.17,z=-.22 ; hind leg (12,13,14) at x=.13,z=.36
    x,z=.18,-.22; m.add('fleg','pale2',disp(u(cap((x-.02,.62,z),(x,.34,z),.066,.036),cap((x,.34,z),(x,.09,z),.034,.026),ell((x-.01,.53,z),(.062,.10,.075)),k=.03),lambda p:-vn(p,18)*.004),.0085,620,(7,6,.29,.39),0,True,(4,3,.29,.39)); m.add('fpad','black',inter(shell(ell((x-.005,.60,z),(.088,.10,.10)),.0095),half((-1,-.4,0),-(x+.01)-.4*.55),k=.01),.0085,380,6,0,True,3); m.add('fguard','iron',inter(shell(cap((x,.34,z),(x,.09,z),.046,.036),.0085),box((x,.235,z-.04),(.07,.085,.055),.015),k=.008),.0075,300,7,0,True,4)
    m.add('fclaw','bone',u(*[cap((x+i*.026,.05,z-.03),(x+i*.040,.008,z-.13),.0135,.003) for i in(-1,0,1)],cap((x,.10,z+.03),(x,.22,z+.13),.017,.003)),.0062,420,8,0,True,5); m.add('fpaw','pale2',ell((x,.055,z-.02),(.044,.042,.055)),.0085,200,8,0,True,5)
    x,z=.135,.38; m.add('hleg','pale2',disp(u(cap((x-.01,.60,z),(x+.02,.33,z),.082,.042),cap((x+.02,.33,z),(x+.02,.10,z),.038,.026),ell((x,.52,z),(.07,.11,.095)),k=.03),lambda p:-vn(p,18)*.004),.0085,620,(13,12,.28,.38),0,True,(10,9,.28,.38)); m.add('hclaw','bone',u(*[cap((x+.02+i*.026,.05,z-.03),(x+.02+i*.038,.008,z-.115),.013,.003) for i in(-1,0,1)]),.0062,300,14,0,True,11); m.add('hpaw','pale2',ell((x+.02,.055,z-.015),(.042,.042,.055)),.0085,180,14,0,True,11); m.add('hpl','black',inter(shell(ell((x,.53,z),(.085,.125,.11)),.0095),half((-1,-.3,0),-(x+.02)-.3*.5),k=.01),.0085,320,12,0,True,9)
    m.add('tail','pale2',u(cap((0,.64,.46),(0,.70,.66),.05,.03),cap((0,.70,.66),(0,.80,.82),.03,.012),k=.02),.009,360,1); m.add('stinger','bone',cap((0,.80,.82),(0,.92,.88),.018,.003),.006,100,1); return m
ALL=dict(hero=(hero,.8),rifler=(rifler,.6),breaker=(breaker,.58),bruiser=(bruiser,.58),warlord=(warlord,.7),skitter=(skitter,.6))
def run(k): f,d=ALL[k]; m=f().bake(d); m.parts=[]; return m
if __name__=='__main__':
    from multiprocessing import Pool; import time; t=time.time()
    with Pool(4) as p: r=p.map(run,list(ALL),chunksize=1)
    pack(r,'../out/models/chars.bin'); print(time.time()-t)
