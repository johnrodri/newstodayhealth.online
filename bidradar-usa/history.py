import csv,datetime as dt,io,sys,urllib.request,json,re,pathlib
def report(local=None):
    csv.field_size_limit(10000000)
    today=dt.datetime.now(dt.timezone.utc).date()
    start=str(today-dt.timedelta(days=89))
    end=str(today)
    src=open(local,'rb') if local else urllib.request.urlopen('https://sam.gov/api/prod/fileextractservices/v1/api/download/Contract%20Opportunities/datagov/ContractOpportunitiesFullCSV.csv?privacy=Public',timeout=90)
    html=pathlib.Path(__file__).with_name('index.html').read_text()
    codes=dict(re.findall(r"(\w+):'([\d|]+)'",html.split('const codes={')[1].split('};')[0]))
    words=dict(re.findall(r'(\w+):/([^/]+)/i',html.split('const words={')[1].split('};')[0]))
    stats={}
    national={}
    seen=set()
    with io.TextIOWrapper(src,encoding='utf-8-sig',errors='replace') as f:
        for r in csv.DictReader(f):
            if r['Type'] not in ('Combined Synopsis/Solicitation','Solicitation') or not start<=r['PostedDate'][:10]<=end:continue
            st=r['PopState'].upper()
            if r['PopCountry'] not in ('USA','US',''):continue
            key=(st,r['AAC Code'],r['Sol#'] or r['NoticeId'])
            if key in seen:continue
            seen.add(key)
            for k,pattern in dict(codes,other=r'\d{6}').items():
                if re.match(pattern,r['NaicsCode']):
                    n=national.setdefault(k,[0,0])
                    n[0]+=1
                    n[1]+=r['ResponseDeadLine'][:10]>end
            if not re.fullmatch('[A-Z]{2}',st):continue
            for k in ['other',*codes]:
                if k!='other' and not ((k in words and re.search(words[k],r['Title'],re.I)) or (k not in ('hvac','plumb') and re.match(codes[k],r['NaicsCode']))):continue
                a=stats.setdefault(st+':'+k,[0,0,0])
                a[0]+=1
                a[1]+=bool(r['ResponseDeadLine'] and r['ResponseDeadLine'][:10]<end)
                a[2]+=r['SetASideCode']=='SBA'
    if len(seen)<100 or not codes:raise ValueError('Incomplete SAM extract')
    output=dict(start=start,end=end,stats=stats,national=national)
    try:
        output['money']=funding(start,end,codes,local)
    except Exception as exc:
        print('Spending update unavailable',type(exc).__name__,file=sys.stderr)
        old=json.loads(pathlib.Path(__file__).with_name('preview.json').read_text()).get('history') or {}
        output['money']=old.get('money')
    return output

def funding(start,end,codes,local):
    import concurrent.futures
    def page(i):
        if local: return json.load(open('/tmp/n'+str(i)))
        body=dict(filters=dict(award_type_codes=list('ABCD'),time_period=[dict(start_date=start,end_date=end)]),limit=100,page=i)
        req=urllib.request.Request('https://api.usaspending.gov/api/v2/search/spending_by_category/naics/',data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})
        return json.load(urllib.request.urlopen(req,timeout=30))
    values={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for first in range(1,21,4):
            for f in [pool.submit(page,i) for i in range(first,first+4)]:
                data=f.result()
                for row in data['results']:
                    c=row['code']
                    if not c or not re.fullmatch(r'\d{6}',c):continue
                    if c in values:raise ValueError('Duplicate category')
                    values[c]=row['amount']
                if not data['page_metadata']['hasNext']:
                    if len(values)<500:raise ValueError('Incomplete data')
                    totals={k:round(sum(v for c,v in values.items() if re.match(pattern,c))) for k,pattern in dict(codes,other='.*').items()}
                    return dict(start=start,end=end,totals=totals)
    raise ValueError('Too many pages')
if __name__=='__main__':print(json.dumps(report(sys.argv[1]),separators=(',',':')))
