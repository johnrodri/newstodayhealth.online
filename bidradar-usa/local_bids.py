"""Collect public notices. One public results page per state, no session or login."""
import datetime as dt, re, html, json, urllib.request, pathlib, concurrent.futures, sys
from urllib.parse import urlsplit
suffix='/bso/view/search/external/advancedSearchBid.xhtml?openBids=true'
urls={k:'https://'+v+suffix for k,v in dict(IL='www.bidbuy.illinois.gov',MA='www.commbuys.com',NJ='www.njstart.gov',OR='oregonbuys.gov',NV='nevadaepro.com').items()}
urls['MD']='https://data.montgomerycountymd.gov/resource/eeq6-nnwe.json?$where=status%3D%27Active%27&$limit=1000'
urls['AZ']='https://www.chandleraz.gov/business/vendor-services/purchasing/requests-for-bids-and-proposals'
urls['USAC']='https://opendata.usac.org/resource/jp7a-89nd.json?$select=application_number,form_nickname,certified_datetime,billed_entity_name,billed_entity_state,allowable_contract_date&$where=applicant_type%3D%27School%20District%27%20AND%20f470_status%3D%27Certified%27&$order=certified_datetime%20DESC&$limit=2500'
def clean(t):
    return ' '.join(html.unescape(re.sub('<[^>]+>',' ',t)).split())
def collect(old=None,fixtures=None):
    stamp=str(dt.datetime.now(dt.timezone.utc).date())
    def load(k):
        url=urls[k]
        if fixtures: s=(pathlib.Path(fixtures)/k).read_text()
        else:
            with urllib.request.urlopen(url,timeout=22) as response:s=response.read(8000000).decode('utf-8','replace')
        rows={}
        def add(kind,agency,title,date,link,ref,state=k):
            if date>stamp and re.fullmatch('[A-Z]{2}',state) and title and agency:
                dt.date.fromisoformat(date)
                rows[state+ref]=[state,kind,agency[:110],title[:180],date,link,ref]
        if k=='USAC':
            for r in json.loads(s):
                ref=r['application_number']
                if not re.fullmatch('[0-9]+',ref): continue
                add('E-Rate',r['billed_entity_name'],r.get('form_nickname') or 'Network services',r.get('allowable_contract_date','')[:10],'',ref,r.get('billed_entity_state',''))
        elif k=='MD':
            for r in json.loads(s):
                add('County','Montgomery County',r['description'],r.get('closingdate','')[:10],'https://data.montgomerycountymd.gov/Government/Solicitations/eeq6-nnwe?number='+r['number'],r['number'])
        elif k=='AZ':
            for part in s.split('class="panel-title"')[1:]:
                title=clean(part.split('</a>')[0]).lstrip('> ')
                m=re.search(r'(?:Proposal|Bid) No\.\s*([\w-]+).*?Due:\s*([A-Za-z]+ \d+, \d{4})',clean(part))
                if m:add('City','City of Chandler',title,str(dt.datetime.strptime(m[2],'%B %d, %Y').date()),url,m[1])
        else:
            for tr in re.findall('<tr data-ri=.*?</tr>',s,re.S):
                cells=re.findall('<td.*?>(.*?)</td>',tr,re.S)
                href=re.search('href="(/bso/external/bidDetail[^"]+)"',tr)
                if not href or len(cells)<9:continue
                c=list(map(clean,cells))
                try: date=str(dt.datetime.strptime(c[8 if k=='NJ' else 7].split()[0],'%m/%d/%Y').date())
                except (IndexError,ValueError):continue
                agency=c[2]
                kind='School' if 'School District' in agency else 'County' if 'County' in agency else 'City' if agency.startswith(('City of','Town of')) else 'State' if k in ('NJ','NV','IL') or re.search('Department|Executive Office|Division of|DAS On',agency) else 'Other public'
                add(kind,agency,c[6],date,'https://'+urlsplit(url).netloc+html.unescape(href[1]),c[1])
        if not rows:raise ValueError('No future records')
        return dict(asOf=stamp,rows=list(rows.values()))
    out={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        jobs={k:pool.submit(load,k) for k in urls}
        for k,f in jobs.items():
            try:out[k]=f.result()
            except Exception as e:
                print(k,type(e).__name__,file=sys.stderr)
                if old and k in old:out[k]=old[k]
    return out
if __name__=='__main__':
    print(json.dumps(collect(fixtures=sys.argv[1] if len(sys.argv)>1 else None),separators=(',',':')))
