import json,re,subprocess,sys,statistics
from concurrent.futures import ThreadPoolExecutor
M='/tmp/claude-0/s/060944055288/scratchpad/r02/client/src/modules/arranger-studio/style-authoring/core-sound-library/'
SP='/tmp/claude-0/s/060944055288/scratchpad/'
def measure(path):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-loglevel','verbose','-i',path,'-af','apad=whole_dur=0.6,ebur128=framelog=verbose:peak=sample','-f','null','-'],capture_output=True,text=True)
    ms=[float(x) for x in re.findall(r'M:\s*(-?[\d.]+)',r.stderr)]
    pk=re.findall(r'Peak:\s*(-?[\d.]+) dBFS',r.stderr)
    return (max(ms) if ms else -70.0, float(pk[-1]) if pk else -30.0)
def inst_rows(manifest,folders):
    d=json.load(open(M+manifest))['instruments']
    out={}
    for iid,v in d.items():
        sel=[s for s in v['samples'] if s['lowVelocity']<=90<=s['highVelocity']] or v['samples']
        files=[]
        for s in sel:
            for f in folders:
                import os
                if os.path.exists(f+s['file']): files.append(f+s['file']); break
        out[iid]=(v,files)
    return out
jobs={}
for man,folders in (('sampled.json',[SP+'sound/sound-assets/']),('synthesized.json',[SP+'sound/sound-assets/']),('expansion.json',[SP+'deliver/r15-assets/']),('expansion-synth.json',[SP+'deliver/r15-assets/'])):
    jobs[man]=inst_rows(man,folders)
allfiles=sorted({f for j in jobs.values() for _,fs in j.values() for f in fs})
print(len(allfiles),'files',file=sys.stderr)
with ThreadPoolExecutor(8) as ex: res=dict(zip(allfiles,ex.map(measure,allfiles)))
out={}
for man,j in jobs.items():
    for iid,(v,fs) in j.items():
        ms=[res[f][0] for f in fs]; pk=[res[f][1] for f in fs]
        out[iid]={'manifest':man,'family':v['family'],'kind':v['kind'],'n':len(fs),'m':statistics.median(ms) if ms else None,'peak':max(pk) if pk else None,'spread':(max(ms)-min(ms)) if ms else None}
json.dump(out,open(SP+'r15/gain/sample-gain.json','w'),indent=1)
