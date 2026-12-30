import sys,os,re,json; H='work/snd'; sys.path.insert(0,H)
from au import *
ADA=H+'/pk/ada/package/assets/sfx/'; EAR=H+'/pk/storytype_sounds-earshot/package/files/'; V1=H+'/pk/minicut_music-samples-1/package/VSCO-2-CE/'; V2=H+'/pk/minicut_music-samples-2/package/VSCO-2-CE/'; TO=H+'/pk/tiny-orchestra/package/samples/'
OUT=H+'/web/snd/'; os.makedirs(OUT,exist_ok=True)
R=np.random.default_rng(7)
CR={}
for l in open(ADA+'CREDITOS.md'):
    p=[a.strip() for a in l.split('|')]
    if len(p)>5 and p[1].endswith('.ogg'): CR[p[1]]=p[2:5]
import glob
IDX={os.path.basename(p)[:-4]:p for p in glob.glob(ADA+'*/*.ogg')}
used=[]; cache={}
def A(n):
    p=IDX[n]; k=p[len(ADA):]; assert CR[k][2]=='CC0' and 'zapsplat' not in CR[k][1], (k,CR[k])
    used.append(('ada',k,*CR[k])); return _l(p)
def Ea(n): used.append(('ear',n,'','','MIT')); return _l(EAR+n+'.mp3')
def Vs(n):
    p=(V1 if os.path.exists(V1+n) else V2)+n; assert os.path.exists(p),p; used.append(('vsco',n,'','','CC0')); return _l(p)
def To(n): used.append(('tiny',n,'','','CC0')); return _l(TO+n+'.mp3')
def _l(p):
    if p not in cache:
        x=load(p); x=x/ (np.abs(x).max()+1e-9); i=np.argmax(np.abs(x)>.02); cache[p]=x[max(0,i-20):]
    return cache[p].copy()
n_=lambda s:int(s*SR)
def flt(x,t,f,o=2): return S.sosfilt(S.butter(o,f,t,fs=SR,output='sos'),x)
lp=lambda x,f,o=2:flt(x,'low',f,o); hp=lambda x,f,o=2:flt(x,'high',f,o); bp=lambda x,a,b,o=2:flt(x,'band',[a,b],o)
def pitch(x,r):  # resample: r>1 higher and shorter
    t=np.arange(0,len(x)-1,r); return np.interp(t,np.arange(len(x)),lp(x,min(20000,20000/r)) if r>1 else x)
def vpitch(x,rs): # pitch curve
    r=np.interp(np.linspace(0,1,len(x)*3),np.linspace(0,1,len(rs)),rs); t=np.cumsum(r); t=t[t<len(x)-1]; return np.interp(t,np.arange(len(x)),x)
sat=lambda x,d:np.tanh(x*d)/np.tanh(d)
def env(x,a=.001,r=.05):
    # peak follower
    w=n_(r); y=np.abs(x); m=S.lfilter([1],[1,-np.exp(-1/(r*SR))],y*0); e=np.zeros_like(y); k=np.exp(-1/(r*SR)); c=0.
    for i,v in enumerate(y): c=v if v>c else c*k; e[i]=c
    return e
def squash(x,k=.6,r=.04,floor=.004): e=env(x,r=r)/np.abs(x).max(); return x*np.maximum(e,floor)**-k
def dec(x,t60,hold=0.): t=np.maximum(0,np.arange(len(x))/SR-hold); return x*10**(-3*t/t60)
def cut(x,s,e=None): return x[n_(s):n_(e) if e else None]
def fit(x,s,f=.03):
    x=x[:n_(s)].copy() if len(x)>=n_(s) else np.pad(x,(0,n_(s)-len(x))); k=min(n_(f),len(x)); x[-k:]*=np.linspace(1,0,k)**1.5; return x
def nz(s): return R.standard_normal(n_(s))*.35
def thump(f0,f1,s,t60=None,tau=.03):
    t=np.arange(n_(s))/SR; f=f1+(f0-f1)*np.exp(-t/tau); return dec(np.sin(2*np.pi*np.cumsum(f)/SR),t60 or s)*np.minimum(1,t/.0015)
def mix(*L):
    m=max(len(x)+n_(o) for x,g,o in L); y=np.zeros(m)
    for x,g,o in L: y[n_(o):n_(o)+len(x)]+=x*g
    return y
nm=lambda x:x/(np.abs(x).max()+1e-9)
def rn(x,s=.1): # normalise by loudest RMS window
    w=n_(s); e=np.sqrt(np.convolve(x*x,np.ones(w)/w,'full').max()); return x/(e+1e-9)*.25
# K-weighting
def kw(x):
    x=S.lfilter([1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585],x); return S.lfilter([1,-2,1],[1,-1.99004745483398,.99007225036621],x)
def lmax(x,w=.1): y=kw(x)**2; w=min(n_(w),len(y)); return 10*np.log10(np.convolve(y,np.ones(w)/n_(.1),'full').max()+1e-12)-.691
META={}; SRC={}
def out(name,xs,target,length=None,fi=.0004,br=None,dry=False,loop=False,fo=.04,tilt=0):
    global used
    if not isinstance(xs,list): xs=[xs]
    ls=[]; pk=[]
    for i,x in enumerate(xs):
        x=hp(x,28); x=shelf(x,700,tilt) if tilt else x
        if length: x=fit(x,length,fo)
        x=x-0; k=n_(fi); x[:k]*=np.linspace(0,1,k)
        x=nm(x)*.86; k=min(n_(.012),len(x)); 
        if not loop: x[-k:]*=np.linspace(1,0,k)
        xs[i]=x; ls.append(lmax(x))
    m=np.mean(ls)
    for i,x in enumerate(xs):
        x=x*10**(np.clip(m-ls[i],-4,0)/20)  # level-match takes downwards only
        x.astype(np.float32).tofile(H+'/t.f32'); n=f'{name}{i+1 if len(xs)>1 else ""}'
        subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i',H+'/t.f32','-map_metadata','-1','-c:a','libmp3lame','-b:a',f'{br or 96}k',OUT+n+'.mp3'],check=True)
        ls[i]=lmax(x); pk.append(np.abs(x).max())
    META[name]=dict(n=len(xs),l=round(float(np.mean(ls)),1),t=target,s=round(len(xs[0])/SR,2),loop=loop); SRC[name]=sorted(set(used)); used=[]
ONLY=set(sys.argv[1:])
def sec(f):
    if not ONLY or f.__name__ in ONLY: f(); print(f.__name__,flush=True)

# ---------------- guns
def shelf(x,f,g): return x+hp(x,f,1)*(10**(g/20)-1)
def crackle(s,t,lo=900,hi=7500): return dec(bp(nz(s),lo,hi),t)
def gun(close,tail,drive,th,thg,bodylp,t60,L,tg=.5,k=.62,nb=.55,sh=11,extra=()):
    c=nm(sat(shelf(squash(close,k,.03),1800,sh)/2.2,drive)); c=nm(dec(c,t60)); lo=nm(sat(lp(c,300)*3,2)); hi=c if not bodylp else lp(c,bodylp)
    T=nm(dec(squash(cut(tail,.02),.75,.08,.002),L*1.1)); T=shelf(lp(T,6500),1500,6)
    y=mix((hi,1,0),(lo,.25,0),(th,thg*.5,.001),(nm(crackle(t60*1.3,t60*.95)),nb,.001),(T,tg*1.3,.012),*extra); return sat(nm(y),1.9)
@sec
def guns():
    out('rifle',[gun(A(f'rifle_7_62x39_close_{a}'),A(f'rifle_7_62x39_far_0{b}'),3.2,thump(190*j,58,.16,.2),.75,9000,.30,.42,.42) for a,b,j in(('01',1,1),('05',2,1.07),('08',3,.95),('10',1,1.03))],-16.5,.42)
    out('hail',[gun(A(f'rifle_5_56_close_0{a}'),A(f'rifle_5_56_far_0{b}'),4,thump(150*j,48,.14,.17),1.0,7000,.2,.26,.3,extra=((nm(A(f'metal_blunt_heavy_close_0{m}'))[:n_(.1)],.3,.004),)) for a,b,j,m in((1,1,1,1),(2,2,1.06,2),(4,3,.94,3),(5,4,1.02,4))],-16.5,.28)
    out('pistol',[gun(A(f'pistol_45_close_0{a}'),A(f'pistol_45_far_0{b}'),2.8,thump(260*j,90,.1,.13),.55,11000,.24,.4,.16) for a,b,j in((1,1,1),(3,2,1.05),(5,3,.96))],-16,.4)
    def shot(a,f,e,j): return gun(A(f'shotgun_12_close_0{a}'),A(f'shotgun_12_far_0{f}'),4.5,thump(130*j,36,.5,.55,.05),1.25,8500,.55,1.1,.6,extra=((dec(nm(A(f'explosion_small_bang_0{e}')),.9),.55,.002),(dec(lp(nz(.6),1400),.35),1.0,.002)))
    out('shotgun',[shot(1,3,1,1),shot(3,4,9,.94),shot(5,1,6,1.05)],-9,1.1)
    def snp(a,f,j): return gun(A(f'sniper_338_300wm_close_0{a}'),A(f'sniper_338_300wm_far_0{f}'),5,thump(170*j,33,.7,.7,.045),1.1,None,.5,1.9,.85,extra=((dec(cut(nm(A('explosion_grenade_04')),0,1.8),1.7),.42,.01),(hp(dec(nz(.12),.09),2500),.7,0),(np.roll(nm(dec(lp(squash(A(f'rifle_308_3006_far_0{f}'),.8),2600),1.4)),0),.4,.16)))
    out('sniper',[snp(1,1,1),snp(4,3,.95),snp(6,5,1.04)],-8,1.9)
    def rk(l,j): return sat(nm(mix((nm(A(f'launcher_40mm_0{l}')),.9,0),(thump(120*j,32,.6,.6,.06),1.1,0),(dec(pitch(nm(A('rocket_launch_04')),j),1.6),1.0,.005),(dec(hp(pitch(cut(nm(A('rocket_launch_01')),.1),.9*j),250),2.2),.65,.03))),2)
    out('rocket',[rk(3,1),rk(2,.93)],-9,1.8)
    def m(x,g=1,o=0): return (nm(sat(x,1.5)),g,o)
    out('pump',[mix(m(A(f'pump_back_heavy_0{a}'),1,0),m(A(f'pump_forward_heavy_0{b}'),1,.17),(thump(160,80,.06,.06),.5,.2)) for a,b in((1,1),(5,3))],-24,.5)
    out('bolt',[mix(m(A(f'bolt_pull_medium_0{a}')[:n_(.35)],1,0),m(A(f'bolt_push_medium_0{b}')[:n_(.35)],1,.28)) for a,b in((2,2),(5,5))],-25,.62)
@sec
def foeguns():
    def f(x,t,j,L,b): return gun(lp(x,5000),t,3,thump(150*j,60,.14,.16),.5,4200,.22,L,.8,extra=b)
    out('frifle',[f(A(f'rifle_308_3006_close_0{a}'),A(f'rifle_7_62x39_far_0{b}'),j,.5,()) for a,b,j in((1,1,1),(4,2,1.05),(6,3,.94))],-16,.5)
    out('fshot',[f(A(f'shotgun_12_close_0{a}'),A(f'shotgun_12_far_0{b}'),.7,.8,((dec(nm(A(f'explosion_small_bang_0{e}')),.7),.5,0),)) for a,b,e in((2,1,1),(6,5,7))],-16.5,.8)
    out('fmini',[f(pitch(A(f'rifle_7_62x39_close_{a}'),.8),A(f'shotgun_12_far_0{b}'),.8,.3,((nm(A(f'metal_blunt_heavy_close_0{b}'))[:n_(.1)],.2,0),)) for a,b in(('02',1),('07',2),('11',3))],-18.5,.3)
    out('frocket',mix((nm(A('launcher_40mm_05')),.8,0),(thump(110,34,.5,.5),.9,0),(dec(lp(nm(cut(A('rocket_launch_06'),0)),2500),2),.9,0)),-12,1.6)
@sec
def boom():
    def ex(g,c,j,d): return sat(nm(mix((pitch(nm(A(f'explosion_grenade_0{g}')),j),1,0),(nm(squash(A(f'explosion_small_bang_0{c}'),.5)),.5,0),(thump(95*j,24,1.3,1.3,.09),1.15,0),(dec(lp(nz(.9),900),.5),1.2,0),(dec(cut(nm(A('explosion_far_close_04')),0,2.8),2.8),.55,.03),(nm(A(f'debris_rain_stone_0{d}')),.16,.42),(nm(A(f'debris_rain_mixed_0{d}')),.14,.7))),2.4)
    out('boom',[ex(4,1,1,1),ex(5,6,.92,3),ex(6,9,1.06,4)],-6,2.8,fo=.5)
    out('dirt',[mix((nm(A(f'debris_rain_stone_0{a}')),1,0),(nm(A(f'rubble_falling_close_0{b}')),.8,.12)) for a,b in((1,1),(5,2))],-24,1.2,fo=.2)
    out('land',mix((nm(sat(A('wood_fall_close_01'),2)),1,0),(nm(A('door_metal_open_shut_05')),.5,.02),(thump(100,30,.6,.6),1.3,0),(dec(lp(nz(.5),700),.4),.9,0),(nm(A('rubble_falling_close_03')),.35,.1),(nm(A('metal_blunt_heavy_close_02')),.4,.13)),-12,1.3,fo=.3)
    out('whistle',(lambda t:nm(bp(nz(.8),500,3500))*(t/.8)**2)(np.arange(n_(.8))/SR),-22,.8)
@sec
def hits():
    out('chip',[mix((nm(A(f'masonry_bullet_close_{a}')),1,0),(nm(A(f'debris_rain_stone_0{b}')),.3,.03)) for a,b in(('01',4),('03',7),('05',8),('21' if 'masonry_bullet_close_21' in IDX else '02',6))],-25,.4)
    out('flesh',[mix((nm(A(f'soft_bullet_close_0{a}')),1,0),(nm(pitch(A(f'flesh_fruit_splat_close_0{b}'),1.3)),.5,.01),(nm(crackle(.05,.05)),.5,0),(thump(180,70,.08,.08),.22,0)) for a,b in((1,1),(3,2),(5,3),(7,1))],-20,.28,tilt=15)
    out('head',[sat(nm(mix((nm(A(f'crack_close_0{a}')),.9,0),(nm(A(f'flesh_fruit_splat_close_0{b}')),1,.012),(thump(220,60,.16,.16),.45,0),(nm(crackle(.09,.08,2000,8000)),.7,0))),2) for a,b in((2,2),(5,3))],-13.5,.5,tilt=6)
    out('gore',[sat(nm(mix((nm(pitch(A(f'flesh_fruit_splat_close_0{a}'),.8)),1,0),(shelf(nm(A(f'body_fall_0{b}')),900,8),.4,.12),(nm(crackle(.12,.12,1200,6000)),.4,0),(thump(120,45,.25,.25),.3,0))),1.6) for a,b in((1,1),(2,3),(3,4))],-17,.7,tilt=14)
    out('hurt',[sat(nm(mix((nm(A(f'punch_hit_alt_0{a}')),1,0),(nm(crackle(.08,.08,700,4000)),.5,0),(thump(130,42,.25,.25),.55,0),(nm(lp(A(f'soft_bullet_close_0{a}'),2500)),.6,.01))),2) for a in(1,3,5)],-14,.4,tilt=12)
    out('armor',mix((nm(A('metal_blunt_heavy_close_05')),1,0),(nm(A('clang_04')),.5,.0),(nm(A('glass_shatter_close_02')),.35,.02),(thump(140,45,.3,.3),1,0),(nm(A('metal_fall_close_07')),.35,.18)),-13,1.1,fo=.3)
    out('cover',[sat(nm(mix((nm(A(f'body_fall_0{a}')),1,0),(nm(A(f'masonry_blunt_close_0{b}')),.7,0),(thump(110,40,.2,.2),.4,0),(nm(crackle(.1,.09,500,3500)),.4,0),(nm(A(f'cloth_rustle_{c}')),.6,0),(nm(A(f'metal_blunt_light_close_0{a}')),.2,.03))),1.6) for a,b,c in((2,1,'09'),(5,3,'11'))],-17,.5,tilt=12)
    out('roll',[mix((nm(A(f'cloth_rustle_{c}')),1,0),(nm(A(f'body_fall_0{a}')),.55,.13),(nm(A(f'gravel_hit_close_{g}')),.25,.2)) for a,c,g in((1,'10','24'),(4,'12','25'))],-25,.6)
    out('melee',[mix((nm(A(f'punch_swing_0{a}')),.8,0),(nm(A(f'punch_hit_alt_{b}')),.9,.09),(nm(crackle(.06,.06)),.4,.09),(thump(140,55,.12,.12),.4,.09)) for a,b in((1,'06'),(4,'08'))],-18,.45,tilt=9)
    out('throw',[pitch(nm(A(f'swing_whoosh_alt_{a}')),.8) for a in('05','12')],-24,.45)
    out('bounce',[mix((nm(A(f'metal_blunt_light_close_0{a}')),1,0),(nm(A(f'masonry_bullet_close_0{a}')),.4,0)) for a in(1,3,5)],-23,.3)
    out('snag',[nm(A(f'cloth_rustle_{a}')) for a in('13','14')],-29,.4)
@sec
def reload():
    m=lambda x,g=1,o=0,e=None:(nm(sat(cut(x,0,e),1.4)),g,o); th=lambda g,o,f=150:(thump(f,f*.5,.07,.07),g,o)
    out('rl_mag',[mix(m(A('mag_out_medium_02')),m(A(f'mag_out_medium_0{a}'),.7,.05,.4),m(A(f'cloth_rustle_{c}'),.25,.12)) for a,c in((1,'09'),(3,'10'))],-24,.6)
    out('rl_heavy',mix(m(A('mag_out_heavy_02')),m(A('metal_latch_01'),.7,.0),th(.5,.02),m(A('mag_out_heavy_01'),.5,.3)),-22,1.0)
    out('rl_shell',[mix(m(A(f'shell_insert_heavy_0{a}'),1,0,.5)) for a in(1,4,6)],-24,.5)
    out('rl_rocket',mix(m(A('rocket_load_01')),m(A('rocket_seat_01'),.8,.45),th(.5,.5)),-22,1.3)
    out('rl_done',[mix(m(A(f'mag_seat_medium_0{a}')),th(.5,.01),m(A(f'slide_release_medium_0{b}'),1,.16),th(.4,.17)) for a,b in((1,3),(3,4))],-21,.45)
    bell=lambda f,s,g=1:mix(*[(dec(np.sin(2*np.pi*f*r*np.arange(n_(s))/SR),s*q),a,0) for r,a,q in((1,1,1),(2.0,.5,.7),(3.01,.3,.5),(4.2,.14,.3))])
    out('rl_perfect',sat(nm(mix(m(A('slide_release_medium_03'),1.2),m(A('bolt_push_heavy_01'),.7,.02),(thump(170,52,.25,.25),1.5,.01),(nm(A('metal_ping_02')),.3,.05),(bell(587,.6),.2,.05),(bell(880,.8),.26,.12),(bell(1175,.9),.16,.19),(hp(dec(nz(.5),.4),5000),.12,.05))),1.6),-13.5,1.0,fo=.3)
    out('rl_good',mix(m(A('slide_release_medium_01'),1),m(A('charging_handle_pull_medium_02'),.7,.03),(thump(170,75,.1,.1),.8,.01)),-18,.35)
    out('rl_jam',sat(nm(mix(m(A('metal_blunt_heavy_close_04'),1.1),m(pitch(A('charging_handle_pull_medium_02'),.62),1,.03),m(pitch(A('metal_blade_03'),.6),.45,.08,.5),m(pitch(A('bolt_push_medium_03'),.6),.9,.24,.5),(sat(dec(np.sin(2*np.pi*82*np.arange(n_(.42))/SR)+np.sin(2*np.pi*87*np.arange(n_(.42))/SR),.7),3),.38,.02),(thump(120,60,.12,.12),1,.24))),2),-13,.75,fo=.15)
    out('empty',[mix(m(A(f'slide_release_light_0{a}'),1),(thump(400,200,.02,.02),.2,0)) for a in(1,4)],-24,.12)
    out('swap',[mix(m(A(f'cloth_rustle_{c}'),.5),m(A(f'charging_handle_release_medium_0{a}'),.9,.12)) for c,a in(('11',1),('12',3))],-24,.4)
    out('swap_h',mix(m(A('cloth_rustle_09'),.5),m(A('metal_blunt_medium_close_01'),.35,.08),m(A('bolt_push_heavy_01'),.9,.15),th(.8,.17,120)),-20,.6)
@sec
def pick():
    m=lambda x,g=1,o=0,e=None:(nm(sat(cut(x,0,e),1.4)),g,o)
    def tone(f,s,a=.012): t=np.arange(n_(s))/SR; return dec((np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t)+.2*np.sin(6*np.pi*f*t)),s)*np.minimum(1,t/a)
    out('p_ammo',mix(m(A('mag_seat_medium_02')),m(A('shell_insert_heavy_06'),.9,.09),m(A('shell_insert_heavy_02'),.7,.16,.3),m(A('mag_seat_light_06'),.8,.26),(tone(392,.18),.16,.02),(tone(523,.25),.16,.12)),-18,.6,fo=.1)
    out('p_frag',mix(m(A('metal_ping_01'),.5),m(A('item_pickup_leather_01'),.9),m(A('metal_blunt_light_close_02'),.8,.1),m(A('metal_blunt_light_close_04'),.7,.19),(tone(330,.2),.16,.03),(tone(440,.25),.16,.13)),-18,.6,fo=.1)
    out('p_armor',mix(m(A('item_pickup_leather_03'),.7),m(A('plates_hit_01'),.6,.05),m(A('metal_blunt_medium_close_03'),.8,.12),m(A('metal_latch_02'),.9,.28),(thump(140,60,.2,.2),1.1,.12),(tone(196,.5),.22,.12),(tone(294,.6),.22,.2)),-16,.85,fo=.2)
    out('p_gun',sat(nm(mix(m(A('charging_handle_pull_medium_02'),1),m(A('charging_handle_release_medium_04'),1.2,.2),(thump(150,48,.35,.35),1.5,.2),(nm(lp(cut(Vs('Brass/Tenor Trombone/sus/tenortbn_sus_D2_v3_1.wav'),0,.9),3500)),.5,.2),(nm(lp(cut(Vs('Brass/Tenor Trombone/sus/tenortbn_sus_A#1_v3_1.wav'),0,.9),2500)),.35,.2),(nm(A('metal_ping_03')),.25,.22))),1.5),-14,1.3,fo=.5)
@sec
def beasts():
    pig,bear,lion,ele=nm(Ea('pig-oink')),nm(Ea('bear-growl')),nm(Ea('lion-roar')),nm(Ea('elephant-trumpet')); g=lambda s,e:squash(cut(bear,s,e),.45,.08,.05)
    dog=nm(Ea('dog-bark')); snake=nm(Ea('snake-rattle')); hs=nm(Ea('horse-neigh')); cat=nm(Ea('cat-hiss')); keep=list(used)
    def o(*a,**k):
        used.extend(keep); out(*a,**k)
    am=lambda x,f,d:x*(1-d+d*np.abs(np.sin(np.pi*f*np.arange(len(x))/SR)))
    v=lambda x,d=1.6:sat(nm(x),d)
    fade=lambda x,a=.03:x*np.minimum(1,np.arange(len(x))/n_(a))
    o('snarl1',[v(mix((fade(vpitch(g(2.7,3.7),[1.1,1.35,1.0])),.6,0),(vpitch(pig,[.85,1.0,.72]),1,.03))),v(mix((fade(vpitch(g(3.1,4.2),[1.15,1.0,.8])),1,0),(pitch(dog,.7),.6,.08)))],-20,.75,fo=.15)
    o('snarl2',[v(mix((vpitch(pig,[1.5,2.1,1.7]),1,0),(snake[:n_(.5)],.35,0),(cat[:n_(.5)],.35,.02))),v(mix((am(vpitch(cat,[1.5,1.9,1.4]),31,.8),.8,0),(vpitch(pig,[1.9,1.5]),.7,.06)))],-21,.5,fo=.12)
    o('snarl3',[v(mix((fade(vpitch(g(2.6,4.3),[.85,.95,.7])),1,0),(pitch(pig,.55),.5,.1)),2.6),v(mix((fade(vpitch(g(3.0,4.6),[.75,.9,.72])),1,0),(pitch(dog,.5),.7,.12)),2.6)],-18,1.1,fo=.2)
    o('snarl4',[v(mix((fade(vpitch(g(2.4,4.4),[.6,.7,.5])),1,0),(pitch(lion,.9),.8,0)),2.6),v(mix((fade(vpitch(g(2.9,4.6),[.55,.68,.5])),1,0),(vpitch(lion,[.75,.85,.7]),.8,.1)),2.6)],-16,1.6,fo=.3,tilt=4)
    def war(a,b): return v(mix((vpitch(squash(lion,.35,.1,.05),a),1,0),(fade(vpitch(g(2.3,4.6),[.42,.52,.36]),.06),.95,.05),(lp(vpitch(ele,[.42,.5,.36]),2600),.42,.12),(am(lp(vpitch(ele,b),1800),23,.6),.25,.1),(thump(62,30,2,2.2,.3),.5,.02),(vpitch(hs,[.4,.45,.34]),.25,.25)),3)
    o('snarl5',[war([.62,.75,.55],[.28,.36,.25]),war([.7,.62,.5],[.33,.3,.22])],-10.5,2.7,fo=.7,tilt=5)
    o('die1',[v(mix((vpitch(g(3.0,4.1),[1.3,1.0,.6]),1,0),(vpitch(pig,[1.0,.6]),.7,0))),v(mix((vpitch(g(3.3,4.4),[1.1,1.2,.55]),1,0),(vpitch(hs[n_(.8):],[.7,.5]),.5,.02)))],-18,.8,fo=.2)
    o('die2',[v(mix((vpitch(pig,[2.4,1.9,1.0]),1,0),(vpitch(cat,[1.7,1.0]),.5,0))),v(mix((vpitch(hs[n_(.9):],[1.9,1.1]),.8,0),(vpitch(pig,[2.0,1.1]),.8,.03)))],-19,.55,fo=.15)
    o('die3',[v(mix((vpitch(g(2.9,4.5),[1.0,.8,.45]),1,0),(vpitch(pig,[.7,.4]),.6,.05)),2.6),v(mix((vpitch(g(3.1,4.6),[.9,.95,.42]),1,0),(vpitch(lion,[1.2,.8]),.7,0)),2.6)],-16,1.2,fo=.3)
    o('die4',v(mix((vpitch(lion,[1.0,.8,.45]),1,0),(vpitch(g(2.8,4.6),[.7,.6,.33]),1,0),(lp(vpitch(ele,[.7,.35]),3000),.35,.05)),2.8),-13,1.9,fo=.5,tilt=4)
    o('die5',v(mix((vpitch(lion,[.75,.6,.3]),1,0),(vpitch(g(2.5,4.7),[.55,.45,.25]),1,0),(lp(vpitch(ele,[.55,.4,.22]),2600),.6,.1),(thump(70,24,3,3,.5),.7,0)),3),-9,3.6,fo=1.2,tilt=5)
    o('burrow',[mix((nm(A(f'rubble_falling_close_0{a}')),.9,0),(nm(A(f'crumble_close_0{b}')),.6,.1),(dec(lp(nz(1),160,3),1.1),5,0),(nm(A(f'debris_rain_stone_0{a}')),.4,.35),(fade(vpitch(g(2.8,3.7),[.6,.8]),.1)*1,.35,.35)) for a,b in((1,3),(4,4))],-19,1.25,fo=.3,tilt=5)
@sec
def feet():
    st=lambda x,p=1,l=None:nm(pitch(lp(x,l) if l else x,p))
    out('step',[mix((st(A(f'footstep_concrete_alt_0{a}'),.92),1,0),(thump(120,60,.05,.05),.35,0),(nm(A(f'gravel_hit_close_{g}'))[:n_(.12)],.18,.01)) for a,g in((1,'24'),(2,'25'),(3,'22'),(4,'23'))],-31,.22,tilt=5)
    out('run',[mix((st(A(f'footstep_concrete_alt_0{a}'),.85),1,0),(st(A(f'footstep_hard_alt_0{a}'),.8),.6,.004),(thump(130,50,.09,.09),.7,0),(nm(A(f'gravel_hit_close_{g}'))[:n_(.16)],.3,.015)) for a,g in((5,'24'),(2,'25'),(3,'22'),(1,'23'))],-27.5,.26,tilt=6)
    out('stomp',[mix((st(A(f'footstep_concrete_alt_0{a}'),.5,3000),1,0),(thump(95,38,.25,.25),.8,0),(nm(A(f'gravel_hit_close_2{a%4+2}'))[:n_(.2)],.35,.02),(nm(A(f'body_fall_0{a}')),.5,0),(nm(A(f'metal_blunt_medium_close_0{a}')),.1,.02)) for a in(1,3,5)],-20,.45,fo=.1,tilt=11)
    out('claw',[mix(*[(st(A(f'wood_hit_close_0{a}'),1.7)[:n_(.05)],.8,o) for a,o in((x,0),(y,.05),(x,.11))]) for x,y in((1,4),(5,2),(3,1))],-31,.2)
@sec
def saw():
    c=nm(Ea('chainsaw-cut')); u=[('ear','chainsaw-cut','','','MIT')]; body=cut(c,1.7,5.2); eng=nm(A('engine_loop_bike_idle_01'))
    rev=sat(nm(mix((squash(cut(c,1.75,4.6),.3,.1,.1),1,0),(pitch(cut(eng,0,6),1.9)[:n_(2.85)],.45,0))),2.2); out('sawrev',rev,-16,2.8,fi=.001,loop=True,fo=.001)
    used.append(u[0]); w=pitch(squash(cut(c,1.75,5.0),.3,.1,.1),.78); t=np.arange(len(w))/SR; w=w*(.72+.28*np.sign(np.sin(2*np.pi*11.3*t+2*np.sin(2*np.pi*2.7*t)))*.6+.1*np.sin(2*np.pi*5*t)); gur=np.zeros(len(w))
    for i in range(16):
        q=nm(pitch(A(f'flesh_fruit_splat_close_0{i%3+1}'),.7+.6*R.random()))[:n_(.3)]; o=int(R.random()*(len(w)-len(q)-1)); gur[o:o+len(q)]+=q*(.4+.5*R.random())
    out('sawcut',sat(nm(mix((lp(w,6000),1,0),(gur,.55,0),(lp(sat(pitch(cut(eng,0,6),1.35)[:len(w)],3),900),.5,0))),2.8),-13,3.4,fi=.001,loop=True,fo=.001,tilt=5)
    used.append(u[0]); out('sawstart',sat(nm(mix((cut(c,.15,.9)*2,1,0),(vpitch(cut(c,1.3,2.6),[.5,1.1,1.05]),1,.12))),2),-16,.9,fo=.2)
    used.append(u[0]); out('sawkill',sat(nm(mix((vpitch(cut(c,3,4.6),[.9,.6,.75,.4]),.6,0),(nm(pitch(A('flesh_fruit_splat_close_03'),.6)),1,0),(nm(pitch(A('flesh_fruit_splat_close_01'),.7)),1,.18),(nm(pitch(A('flesh_fruit_splat_close_02'),.8)),.9,.36),(thump(90,35,.5,.5),1,0),(nm(A('crack_close_02')),.6,.05),(nm(A('body_fall_03')),.8,.5))),2),-12.5,1.2,fo=.3,tilt=5)
@sec
def loops():
    f=nm(A('rocket_motor_loop_02')); out('flight',sat(nm(mix((hp(f,120),1,0),(lp(nz(1.7),220),2,0))),1.6),-17,1.65,fi=.001,loop=True,fo=.001)
    t=np.arange(n_(2))/SR; x=sum(a*np.sin(2*np.pi*f*t+3*np.sin(2*np.pi*13*t)*.1) for f,a in((92,1),(184,.7),(368,.5),(736,.35),(1104,.3),(1472,.2),(2208,.12)))
    out('spin',nm(sat(x*(.8+.2*np.sin(2*np.pi*46*t)),1.2)+.35*bp(nz(2),900,5000)),-26,2,fi=.001,loop=True,fo=.001)
    out('wind',mix((nm(Ea('wind-gale'))[:n_(7)],1,0),(nm(squash(Ea('wind-mountain'),.3,.3,.1))[:n_(7)],.6,0)),-37,6,fi=.001,loop=True,fo=.001,br=64)
    out('fire',nm(A('fire_loop_01'))[:n_(6)],-42,5.5,fi=.001,loop=True,fo=.001,br=64)
BR='Brass/'
@sec
def horn():
    tb=lambda n,v=3:nm(Vs(BR+f'Tenor Trombone/sus/tenortbn_sus_{n}_v{v}_1.wav')); tu=lambda n:nm(Vs(BR+f'Tuba/sus/Tuba3_sus_{n}_v3_rr1_Mid.wav')); hn=lambda n:nm(Vs(BR+f'F Horn/sus/MOHorn_sus_{n}_v3_1.wav')); dr=lambda n:nm(Vs(f'VSCO 1 Percussion/drums/bass/bdrum_{n}.wav')); ti=lambda n:nm(Vs(f'Percussion/Timpani/Timpani{n}_Hit_v3_rr1_Sum.wav'))
    V_=lambda x:shelf(sat(nm(x),2.2),600,5)
    def blast(xs,L,scoop): # bend up into the note like a real war horn, fall at the end
        y=mix(*[(fit(vpitch(V_(np.concatenate([x[:n_(2)],x[n_(.8):n_(2)],x[n_(.8):n_(2)],x[n_(.8):]]) if len(x)<n_(L*1.3) else x),scoop),L,.5),g,o) for x,g,o in xs]); y=rn(y,.3); return y+.5*bp(sat(y*1.6,1.6),350,1800)
    V_=lambda x:shelf(sat(nm(x),2.2),600,5)
    sc=[.82,.97,1,1,1,1,1,1,1,1,1,1,1,.99,.93]
    hit=lambda:mix((dr('fff_1'),1,0),(nm(ti(1)),.6,0),(thump(80,30,1.1,1.1,.06),.9,0),(dec(lp(nz(.3),1200),.2),.5,0))
    # F1/C2 fifth, one long blast answered by a second, higher
    b1=blast([(tb('F1'),1,0),(tb('C#2') if 0 else pitch(tb('D2'),.891),.6,.02),(tu('F1'),.9,0),(tu('F0') if os.path.exists(V1+BR+'Tuba/sus/Tuba3_sus_F0_v3_rr1_Mid.wav') else pitch(tu('F1'),.5),.7,0),(hn('F2') if os.path.exists(V1+BR+'F Horn/sus/MOHorn_sus_F2_v3_1.wav') else pitch(hn('D2'),1.189),.5,.03)],1.7,sc)
    b2=blast([(pitch(tb('A#1'),1.122),1,0),(tb('F2'),.8,.02),(tu('F1'),.9,0),(pitch(tu('F1'),.5),.7,0),(pitch(hn('A#1'),1.122),.5,.02)],2.6,sc)
    out('horn',sat(nm(mix((nm(hit()),1.5,0),(nm(b1),.62,.07),(nm(hit()),1.5,1.62),(nm(b2),.72,1.69))),1.3),-9,4.5,fo=1.0,br=112)
    b3=blast([(tb('D#1'),1,0),(tb('A#1'),.6,0),(pitch(tu('D#1'),.5),1,0),(tu('A#0'),.8,0),(pitch(tb('F1'),.943),.55,.05)],3.6,[.8,.96,1,1,1,1,1,1,1,1,.99,.97,.9])
    out('hornboss',sat(nm(mix((nm(hit()),1.4,0),(nm(hit()),1.1,.45),(nm(hit()),1.5,.9),(nm(b3),.72,.97),(nm(hit()),1.3,2.6),(nm(hit()),1.5,3.3))),1.4),-8,5.2,fo=1.1,br=112)
    # relief: suspended fourth settling on a warm open major, soft roll underneath
    cel=lambda n:nm(Vs(f'Strings/Cello Section/susvib/susvib_{n}_v1_1.wav'))
    sw=lambda x,a:x*np.minimum(1,np.arange(len(x))/n_(a))
    out('clear',sat(nm(mix((dec(dr('mp_1'),3),.7,0),(sw(fit(hn('A#1'),1.6,.6),.12),.7,0),(sw(fit(pitch(tb('D#1',2),1.122),1.5,.5),.1),.6,0),(sw(fit(pitch(hn('A#1'),1.335),1.5,.5),.1),.5,0),(sw(fit(hn('A#1'),2.6,1.2),.12),.7,1.25),(sw(fit(hn('D2'),2.6,1.2),.12),.65,1.25),(sw(fit(pitch(tb('F2',2),1),2.6,1.2),.12),.5,1.25),(sw(fit(tu('A#0'),2.6,1.2),.1),.6,1.25),(sw(fit(cel('A2')if 0 else pitch(cel('B1'),.944),3,1.3),.3),.5,1.0),(dec(nm(To('cymbal/soft1')),3),.18,1.25),(ti(3),.35,1.25))),1.3),-14,4.2,fo=1.2)
    out('tick',mix((dec(nm(ti(3)),.5),.8,0),(nm(pitch(A('wood_hit_close_03'),.8)),.5,0),(thump(110,65,.15,.15),.7,0)),-16,.5,fo=.15)
    out('ticklast',mix((dr('ff_1'),1,0),(dec(ti(5),.9),.8,0),(nm(A('metal_blunt_heavy_close_01')),.25,0)),-13,.9,fo=.3)
    out('dead',sat(nm(mix((nm(hit()),1,0),(fit(vpitch(tb('D#1'),[1,1,.97,.9,.75]),3,1.4),.7,.1),(fit(vpitch(pitch(tb('F1'),.943),[1,.99,.93,.8]),3,1.4),.6,.1),(fit(vpitch(tu('A#0'),[1,1,.9]),3,1.4),.7,.1),(nm(cut(A('explosion_far_close_04'),0,3)),.6,0))),1.5),-11,3.4,fo=1.3)
    h=nm(Ea('heart-beat')); out('heart',mix((lp(h,400)[:n_(.7)],1,0),(thump(70,42,.16,.16),.5,.02)),-19,.65,fo=.12)
@sec
def music():
    dr=lambda n:nm(Vs(f'VSCO 1 Percussion/drums/bass/bdrum_{n}.wav')); ti=lambda n,r=1:nm(Vs(f'Percussion/Timpani/Timpani{n}_Hit_v3_rr{r}_Sum.wav'))
    out('m_lo',[sat(nm(mix((dec(dr(a),1.6),1,0),(thump(85,44,.5,.5),.6,0),(nm(lp(A(f'wood_blunt_heavy_close_0{w}'),2500)),.3,0))),1.8) for a,w in(('fff_1',1),('fff_2',3))],-19,1.3,fo=.3)
    out('m_mid',[sat(nm(mix((dec(pitch(dr(a),1.7),.6),1,0),(nm(A(f'wood_blunt_heavy_close_0{w}')),.35,0))),1.5) for a,w in(('ff_1',2),('fff_2',4),('fff_1',5))],-22,.6,fo=.15,tilt=5)
    out('m_rim',[mix((nm(A(f'wood_blunt_medium_close_0{a}')),1,0),(nm(A(f'metal_blunt_light_close_0{a}')),.15,0)) for a in(1,3)],-29,.22)
    out('m_metal',[mix((nm(pitch(A(f'metal_blunt_heavy_close_0{a}'),.7)),1,0),(nm(pitch(A(f'clang_0{b}'),.8)),.35,0)) for a,b in((1,2),(3,5))],-26,.9,fo=.4)
    out('m_timp',[dec(ti(1),1.8),dec(ti(1,2),1.8)],-22,1.3,fo=.4)
    cs=lambda n:nm(Vs(f'Strings/Cello Section/spic/spic_{n}.wav'))
    out('m_spic',[mix((cs('E1_v2_RR1'),1,0),(cs('E1_v1_RR1'),.3,.008)),mix((cs('E1_v2_RR2'),1,0),(cs('E1_v1_RR2'),.3,.008))],-24,.5,fo=.15)
    tb=lambda n:nm(Vs(BR+f'Tenor Trombone/sus/tenortbn_sus_{n}_v3_1.wav')); tu=lambda n:nm(Vs(BR+f'Tuba/sus/Tuba3_sus_{n}_v3_rr1_Mid.wav'))
    out('m_brass',sat(nm(mix((fit(pitch(tb('D#1'),1.0595),1.4,.7),1,0),(fit(pitch(tb('A#1'),1.0595),1.4,.7),.5,0),(fit(pitch(tu('D#1'),1.0595),1.4,.7),.8,0))),1.8),-21,1.4,fo=.6)
    def ll(x,L): # static-ish pad from the steady middle of a note
        e=n_(min(3.2,len(x)/SR-.4)); g=n_(.9); w=np.hanning(g); y=np.zeros(n_(L)+2*g); h=g//6; hi=max(n_(.5)+10,e-g)
        for i in range(0,n_(L)+g,h):
            o=int(n_(.45)+R.random()*(hi-n_(.45))); y[i:i+g]+=x[o:o+g]*w
        y=y[g//2:g//2+n_(L)]; e=np.sqrt(np.convolve(y*y,np.ones(n_(.5))/n_(.5),'same')); return .3*y/(np.maximum(e,e.max()*.2))
    cel=lambda n,v=1:nm(Vs(f'Strings/Cello Section/susvib/susvib_{n}_v{v}_1.wav')); L=9.0; t=np.arange(n_(L))/SR; T=2*np.pi*t/8.0
    b=nm(To('basses/E1'))
    out('m_calm',mix((ll(cel('E1'),L)*(.8+.2*np.sin(T)),1,0),(ll(cel('E1') if 0 else pitch(cel('A2'),.749),L)*(.35+.3*np.sin(T+2)),.55,0),(ll(pitch(cel('F2'),1.0),L)*np.maximum(0,np.sin(T/1+4))**2,.22,0),(ll(b,L),.7,0)),-31,8.8,fi=.001,loop=True,fo=.001,br=80)
    out('m_dark',lp(mix((ll(cel('E1',3),L)*(.75+.25*np.sin(T*2)),1,0),(ll(pitch(cel('E1',3),1.0595),L)*(.3+.3*np.sin(T)),.5,0),(ll(pitch(tb('F1'),.944),L)*(.5+.4*np.sin(T+1)),.4,0),(ll(b,L),.9,0)),1800),-27,8.8,fi=.001,loop=True,fo=.001,br=80)
import pickle
mf=H+'/meta.pkl'; old=pickle.load(open(mf,'rb')) if os.path.exists(mf) and ONLY else ({},{})
old[0].update(META); old[1].update(SRC); pickle.dump(old,open(mf,'wb'))
