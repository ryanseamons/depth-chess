# Gets public Lichess rapid games for players rated about 900-1200. Names are used only to fetch, then dropped.
# Usage: python3 eval/fetch.py <a Lichess PGN file to pick players from> eval/data/games <how many players>
import re,random,json,urllib.request,time,os,sys
random.seed(20261229)
src,out,want=sys.argv[1],sys.argv[2],int(sys.argv[3])
names=set()
for x in open(src,errors='ignore').read().split('\n[Event ')[1:]:
    g=lambda k:(re.search(k+r' "([^"]+)',x) or [0,''])[1]
    tc=g('TimeControl').split('+')[0]
    if tc.isdigit() and 600<=int(tc)<=900:
        for c in('White','Black'):
            if g(c+'Elo').isdigit() and 900<=int(g(c+'Elo'))<=1200: names.add(g(c))
names=sorted(names); random.shuffle(names); names=names[::-1]; print(len(names),'candidates'); kept=0; t=time.time()
for n in names:
    if kept>=want or time.time()-t>540: break
    u=f'https://lichess.org/api/games/user/{n}?rated=true&perfType=rapid&max=60&clocks=true&opening=true&since=1791000000000&pgnInJson=false'
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers={'Accept':'application/x-ndjson','User-Agent':'chess-eval'}),timeout=60).read().decode()
    except Exception as e:
        print('skip',str(e)[:60]); time.sleep(60 if '429' in str(e) else 2); continue
    gs=[]
    for l in filter(None,r.split('\n')):
        g=json.loads(l); w=g['players']['white'].get('user',{}).get('name','').lower(); you='w' if w==n.lower() else 'b'
        if g.get('variant')!='standard' or not g.get('moves') or not g.get('clocks'): continue
        k=len(g['moves'].split()); 
        if k<24 or g['clock']['initial']<600: continue
        res='draw' if 'winner' not in g else 'win' if g['winner'][0]==you else 'loss'
        gs.append(dict(san=g['moves'],you=you,outcome=res,ended=g['status'],clocks=[c/100 for c in g['clocks']],init=g['clock']['initial'],inc=g['clock']['increment'],rating=g['players']['white' if you=='w' else 'black'].get('rating'),opening=(g.get('opening') or {}).get('name')))
    if len(gs)<40: continue
    json.dump(gs,open(f'{out}/p{kept:02d}.json','w')); kept+=1; print(kept,len(gs),sum(g['outcome']=='loss' for g in gs),flush=True); time.sleep(1)
