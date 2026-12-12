(()=>{
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const sba='https://www.sba.gov/Certifications/'
const options=[
 ['First time bidding','Start with SAM.gov','For federal prime bids, review entity registration and check your status. Registration is free.','https://sam.gov/entity-registration'],
 ['Interested in working under a prime contractor','Explore SBA SUBNet','Search subcontracting posts from prime contractors. Check the scope and supplier requirements.','https://legacy.sba.gov/federal-contracting/contracting-guide/prime-subcontracting/subcontracting-opportunities'],
 ['Need a bid or performance bond','SBA surety bond guarantees','Ask a participating surety whether the contract and your business qualify for a guarantee.','https://www.sba.gov/loans/additional-funding-opportunities/surety-bonds/'],
 ['Women-owned and controlled','WOSB / EDWOSB','Check ownership, control, industry and certification requirements for women-owned business set-asides.',sba],
 ['Owned and controlled by a service-disabled veteran','SDVOSB','Review SBA veteran certification requirements and qualifying ownership.',sba],
 ['Interested in location-based programs','HUBZone','Check your principal office address and employee residency. A ZIP code alone cannot determine eligibility.','https://maps.certify.sba.gov/hubzone/map'],
 ['Explore disadvantaged business development','8(a) Business Development','Check ownership, economic and social disadvantage and business history criteria.',sba]
]
const keywords={auto:'vehicle|automotive|fleet|truck|tire|engine repair',clean:'cleaning|custodial|janitorial',hvac:'heating|hvac|air conditioning|chiller|boiler',yard:'mowing|landscap|tree |grounds',electrical:'electric|lighting',paint:'paint',plumb:'plumb|sewer',waste:'waste|trash|refuse',roof:'roof',moving:'moving|relocation',security:'guard|security',catering:'catering|meals',construction:'renovation|construction|repair|paving',health:'health|medical|nursing',cleaning:'custodial|facilities|maintenance',it:'network|software|internet|website|computer|data center|e.?rate|fiber',transport:'transport|freight|bus ',energy:'water|energy|fuel',professional:'consult|audit|legal|accounting',food:'food|meal|catering',manufacturing:'supply|equipment|materials',trade:'supplies|goods',services:'service',education:'training|education',agriculture:'farm|agricultur'}
window.regionalRadar=(root,data,state,trade,member=false)=>{
 const shadow=root.shadowRoot||root.attachShadow({mode:'open'})
 const today=new Date().toISOString().slice(0,10)
 const rows=Object.values(data||{}).flatMap(x=>x.rows.filter(r=>r[4]>today).map(r=>[...r,x.asOf])).sort((a,b)=>a[4].localeCompare(b[4]))
 const states='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AS MP'.split(' ')
 const $=s=>shadow.querySelector(s)
 shadow.innerHTML=`<style>:host{display:block;color:#142d45;text-align:left;font:16px/1.5 system-ui,sans-serif}*{box-sizing:border-box}section{border:1px solid #d9e3ec;border-radius:18px;padding:clamp(14px,3vw,30px);background:white;margin:18px 0}h2,h3,p{margin:0 0 12px}h2{font-size:clamp(22px,4vw,30px);line-height:1.15}small{display:block;color:#496176;font-size:13px;margin:6px 0}b{color:#065d4d}a{color:#135582;font-weight:700}a,article{overflow-wrap:anywhere}select,input,button{font:inherit;color:inherit;max-width:100%;padding:9px;background:white;border:1px solid #b7cad7;border-radius:8px}button{background:#123459;color:white;cursor:pointer;font-weight:bold}.filters,.counts{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.filters label{font-size:14px;flex:1 1 130px}.filters select,.filters input{width:100%;display:block;font-size:16px}article{border-top:1px solid #dde6ec;padding:13px 0}.counts span{flex:1 1 100px;background:#eef6f7;padding:10px;border-radius:9px;font-size:13px}.counts b{display:block;font-size:23px}summary{font-weight:700;cursor:pointer;margin:12px 0}.check{display:block;margin:10px 0}input[type=checkbox]{accent-color:#086548;width:17px;height:17px;vertical-align:middle}.note{padding:12px;background:#ecf7f0;border-radius:9px;margin:12px 0}</style>
 <section><small>BEYOND FEDERAL CONTRACTS</small><h2>State, city, county & school notices</h2>
 <p>Browse selected sources separately from your federal results.</p>
 <div class="filters"><label>Location<select id="loc"><option value="">All locations</option>${states.map(x=>'<option>'+x+'</option>').join('')}</select></label><label>Buyer / program<select id="kind"><option value="">All types</option>${['State','City','County','School','E-Rate','Other public'].map(t=>'<option>'+t+'</option>').join('')}</select></label><label>Title or buyer<input id="term" placeholder="e.g. fuel"></label></div>
 <div class="counts"></div><small>Counts reflect location before keyword and buyer filters. E-Rate is a separate school connectivity program. Sources can overlap.</small>
 <div id="hits"></div><button id="more">Show more</button>
 <details><summary>Coverage & source dates</summary>First public results pages from IL, MA, NJ, NV and OR. Additional sources include Chandler, AZ and Montgomery County, MD. E-Rate shows recent district Form 470 filings from the latest 2,500 certified applications with a future allowable contract date. All listings are samples and may include requests for information or amendments. Confirm deadlines, changes and eligibility with each buyer.
 <p>${Object.entries(data||{}).map(([k,v])=>esc(k)+' · '+esc(v.asOf)).join(' / ')}</p><a target="_blank" rel="noopener" href="https://www.naspo.org/research-and-innovation/rosp-category/procurement-website/">Find state portals ↗</a></details></section>
 <section><small>YOUR BUSINESS PROFILE</small><h2>What could help you bid?</h2><p>Choose what applies. These answers stay in this tab and are cleared when you reload.</p>
 ${options.map(([label],i)=>'<label class="check"><input type="checkbox" value="'+i+'"> '+label+'</label>').join('')}
 <div id="recommend" aria-live="polite"></div><small>These are programs to investigate. Only the relevant agency can confirm eligibility. Funding and awards are not guaranteed.</small></section>`
 $('#loc').value=state||''
 const limit=member?15:3
 let shown=limit
 function paint(){
 const loc=$('#loc').value,type=$('#kind').value,q=$('#term').value.toLowerCase().trim()
 const pool=rows.filter(r=>!loc||r[0]===loc)
 $('.counts').innerHTML=['State','City','County','School','E-Rate','Other public'].map(k=>'<span><b>'+pool.filter(r=>r[1]===k).length+'</b>'+k+'</span>').join('')
 const score=r=>keywords[trade]&&(new RegExp(keywords[trade],'i').test(r[3])||trade==='it'&&r[1]==='E-Rate')?1:0
 const list=pool.filter(r=>(!type||type===r[1])&&(!q||[r[2],r[3],r[6]].join(' ').toLowerCase().includes(q))).sort((a,b)=>score(b)-score(a))
 $('#hits').innerHTML=(list.length?'<p><b>'+list.length+(list.length===1?' record':' records')+'</b> · All trades. Verify each notice.</p>':'<p>No results in this sample. Try all locations or clear filters.</p>')+list.slice(0,shown).map(r=>{
 const [st,k,name,title,date,url,id,stamp]=r
 const link=k==='E-Rate'?'https://opendata.usac.org/E-Rate/E-Rate-Open-Competitive-Bidding-Basic-Information-/jp7a-89nd?application_number='+encodeURIComponent(id):url
 if(!/^https:\/\//.test(link))return ''
 return '<article><small>'+esc(st+' · '+k+' · '+name)+(score(r)?' · Possible trade match':'')+'</small><strong>'+esc(title)+'</strong><small>'+esc(id)+' · '+(k==='E-Rate'?'Earliest contract date '+esc(date)+' · Check the RFP for the bid deadline':'Listed due/opening date '+esc(date))+' · Retrieved '+esc(stamp)+'</small><a target="_blank" rel="noopener" href="'+esc(link)+'">Check official notice ↗</a></article>'
 }).join('')
 $('#more').hidden=list.length<=shown
 $('#more').textContent=member?'Show more':'See membership plans'
 }
 function programs(){
 const selected=[...shadow.querySelectorAll('input:checked')].map(x=>+x.value)
 const picks=selected.length?selected:[0,...(['construction','roof','hvac','plumb','electrical','paint'].includes(trade)?[2]:[1])]
 $('#recommend').innerHTML='<div class="note"><b>'+(selected.length?'Your program shortlist':'Suggested starting points')+'</b></div>'+picks.map(i=>'<article><a target="_blank" rel="noopener" href="'+options[i][3]+'">'+options[i][1]+' ↗</a><p>'+options[i][2]+'</p></article>').join('')+'<a href="'+sba+'" target="_blank" rel="noopener">Explore SBA certifications ↗</a>'
 }
 shadow.querySelector('section').oninput=()=>{shown=limit;paint()}
 shadow.querySelector('section:last-child').onchange=programs
 $('#more').onclick=()=>{if(!member){location.hash='planes';return}shown+=limit;paint()}
 paint();programs()
}
})()
