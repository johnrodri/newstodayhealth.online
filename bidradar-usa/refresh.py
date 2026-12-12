"""Refresh the public preview from BidRadar's public federal feed."""
from datetime import datetime,timezone
import json,re,sys,urllib.request,pathlib
url='https://bidradar-usa-app-wewin7.vercel.app/api/tenders'
data=json.load(open(sys.argv[1]) if len(sys.argv)>1 else urllib.request.urlopen(url,timeout=60))
now=datetime.now(timezone.utc)
when=datetime.fromisoformat(data['fetchedAt'].replace('Z','+00:00'))
if data['mode']!='live' or abs((now-when).total_seconds())>172800:
    raise ValueError('Unavailable or stale feed')
rows={}
for t in data['tenders']:
    n=t.get('noticeId','')
    d=t.get('deadline') or ''
    if not re.fullmatch('[a-f0-9]{32}',n) or not re.fullmatch(r'\d{4}-\d\d-\d\d',d) or d<now.date().isoformat():continue
    if t.get('noticeType') not in ('Solicitation','Combined Synopsis/Solicitation'):continue
    rows[n]=[t.get('title','')[:200],t.get('state') or '',t.get('city') or '',d,t.get('solNumber') or '',','.join(map(str,t.get('naics') or [])),t.get('setAsideCode')=='SBA']
if len(rows)<10:raise ValueError('Incomplete response')
result={'asOf':when.date().isoformat(),'rows':rows}
pathlib.Path(__file__).with_name('preview.json').write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False)+'\n')
