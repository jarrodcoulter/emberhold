import numpy as np
from PIL import Image
from scipy import ndimage as ndi
a=np.load('work/gfx/sky.npy'); H,W,_=a.shape; full=2048
u=np.linspace(0,1,W,endpoint=False)
# height (v) above which each column is clean sky; the photographed town sits below it
pts=[(0,.40),(.03,.395),(.12,.395),(.20,.32),(.26,.32),(.30,.39),(.38,.44),(.47,.49),(.60,.492),(.88,.492),(.925,.42),(.96,.425),(1,.40)]
L=np.interp(u,*zip(*pts)); L=ndi.gaussian_filter1d(L,50,mode='wrap'); 
n=512*2; v=np.linspace(0,.5,n)[:,None]; keep=.16
vv=np.where(v<keep,v,keep+(v-keep)*(L[None]-keep)/(.5-keep))
c=[vv*full,np.broadcast_to(np.arange(W),(n,W))]
o=np.stack([ndi.map_coordinates(a[...,i],c,order=1,mode='nearest') for i in range(3)],-1)
l=(o@np.array([.3,.59,.11]))[...,None]; o=l*.38+o*.62; o*=np.array([1.03,.97,.9]); hz=np.linspace(0,1,n)[:,None,None]
o=o*(.80+.2*hz)**1.1; o=np.clip(o,0,1)**1.22
im=Image.fromarray((o*255).astype(np.uint8)).resize((2048,512),Image.LANCZOS); im.save('../out/tex/sky.webp',quality=92,method=6); im.save('../sky2.png')
