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
    seen=set()
    with io.TextIOWrapper(src,encoding='utf-8-sig',errors='replace') as f:
        for r in csv.DictReader(f):
            if r['Type'] not in ('Combined Synopsis/Solicitation','Solicitation') or not start<=r['PostedDate'][:10]<=end:continue
            st=r['PopState'].upper()
            if not re.fullmatch('[A-Z]{2}',st) or r['PopCountry'] not in ('USA','US',''):continue
            key=(st,r['AAC Code'],r['Sol#'] or r['NoticeId'])
            if key in seen:continue
            seen.add(key)
            for k in ['other',*codes]:
                if k!='other' and not ((k in words and re.search(words[k],r['Title'],re.I)) or (k not in ('hvac','plumb') and re.match(codes[k],r['NaicsCode']))):continue
                a=stats.setdefault(st+':'+k,[0,0,0])
                a[0]+=1
                a[1]+=bool(r['ResponseDeadLine'] and r['ResponseDeadLine'][:10]<end)
                a[2]+=r['SetASideCode']=='SBA'
    if len(seen)<100 or not codes:raise ValueError('Incomplete SAM extract')
    return dict(start=start,end=end,stats=stats)
if __name__=='__main__':print(json.dumps(report(sys.argv[1]),separators=(',',':')))
