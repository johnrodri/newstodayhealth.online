"""Refresh only the public sample. The member feed requires authentication."""
from datetime import datetime,timezone
import json,re,sys,urllib.request,pathlib
url='https://bidradar-usa-app-wewin7.vercel.app/api/preview'
from local_bids import collect
dest=pathlib.Path(__file__).with_name('preview.json')
previous=json.loads(dest.read_text())
local=collect(previous.get('local'))
def federal():
    data=json.load(open(sys.argv[1]) if len(sys.argv)>1 else urllib.request.urlopen(url,timeout=60))
    today=datetime.now(timezone.utc).date()
    stamp=datetime.fromisoformat(data['asOf']).date()
    if not 0 <= (today-stamp).days <= 2: raise ValueError('Stale sample')
    rows={}
    for n,t in data['rows'].items():
        if not re.fullmatch('[a-f0-9]{32}',n) or not isinstance(t,list) or len(t)!=7:continue
        if not all(isinstance(x,str) for x in t[:6]) or not isinstance(t[6],bool):continue
        if re.fullmatch(r'\d{4}-\d\d-\d\d',t[3]) and t[3]>=today.isoformat(): rows[n]=t
    if len(rows)<10: raise ValueError('Incomplete public sample')
    return stamp.isoformat(),rows
try: asof,rows=federal()
except Exception:
    print('Federal preview unavailable, keeping dated snapshot')
    asof,rows=previous['asOf'],previous['rows']
from history import report
try: history=report()
except Exception:
    print('SAM report unavailable, keeping dated snapshot')
    history=json.loads(pathlib.Path(__file__).with_name('preview.json').read_text()).get('history')
dest.write_text(json.dumps(dict(asOf=asof,rows=rows,history=history,local=local),separators=(',',':'),ensure_ascii=False)+'\n')
