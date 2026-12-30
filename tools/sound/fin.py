import pickle,json,os
H='work/snd'; m,src=pickle.load(open(H+'/meta.pkl','rb'))
for k in ('whistle','m_dummy'): 
    m.pop(k,None); src.pop(k,None)
    p=f'{H}/web/snd/{k}.mp3'; os.path.exists(p) and os.remove(p)
b='{ '+', '.join(f"{k}: [{v['n']}, {round(10**((v['t']-v['l'])/20),3)}{', 1' if v['loop'] else ''}]" for k,v in m.items())+' }'
open(H+'/web/sound.js','w').write(open(H+'/sound.src.js').read().replace('/*BANK*/',b))
