// Run from the site root. Manual runs only simulate the rollout in memory.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const dates=['06','13','20','27'].map(day=>'2027-01-'+day)
const root='https://odetma.github.io/'
const read=f=>fs.readFileSync(f,'utf8')
const pack=date=>'.github/january/'+date+'.bin'
const utc=d=>Date.parse(d+'T07:00:00Z') // Jerusalem in January
const preview=process.env.GITHUB_EVENT_NAME!=='schedule'
const now=Date.now()
const json=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const search=/const paths=(\[.*?\]),index=(\[.*?\])\r?\n/
const graph=/<script type="application\/ld\+json">(.*?)<\/script>/
const text=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;')
function decode(date){
 const data=fs.readFileSync(pack(date))
 const cipher=crypto.createDecipheriv('aes-256-gcm',Buffer.from(process.env.CONTENT_KEY,'base64'),data.subarray(0,12))
 cipher.setAuthTag(data.subarray(-16))
 cipher.setAAD(Buffer.from(date))
 const x=JSON.parse(Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]))
 assert(x.date===date&&/^[a-z-]+\.html$/.test(x.file))
 x.page=require('./video.cjs').correctPage(x.page)
 return x
}
function card(x){
 if(x.group==='Insight')return '<a class="story" href="'+x.file+'"><span class="kicker">'+text(x.tag)+'</span><h3>'+text(x.title)+' →</h3><p>'+text(x.deck)+'</p></a>'
 const csv=x.group==='Power Automate'
 const art='<svg class="art" viewBox="0 0 380 162" aria-hidden="true" style="background:'+(csv?'#dcedfa':'#f1e2f6')+'"><g fill="white" stroke="#284b55" stroke-width="2"><rect x="43" y="32" width="133" height="98" rx="9"/><path d="M43 56H176M43 80H176M43 104H176M94 56V130M176 81H227M216 72L227 81L216 90"/><rect x="240" y="32" width="94" height="98" rx="10"/></g><path d="M55 44H116M107 68H160M107 92H138M107 116H151" stroke="#218477" stroke-width="6"/><rect x="252" y="63" width="70" height="36" rx="5" fill="'+(csv?'#126958':'#693276')+'"/><text x="287" y="87" text-anchor="middle" font-size="17" font-weight="bold" fill="white">'+(csv?'CSV':'Patch')+'</text></svg>'
 return '<a class="card" href="'+x.file+'" data-group="'+x.group+'">'+art+'<div class="copy"><span class="meta">'+x.tag+' · Written guide</span><h3>'+text(x.title)+'</h3><p>'+text(x.deck)+'</p><span class="arrow">Read guide →</span></div></a>'
}
function build(time){
 const files=new Map(),get=f=>files.get(f)??read(f)
 const pages=fs.readdirSync('.').filter(f=>f.endsWith('.html')&&search.test(read(f)))
 assert(pages.includes('index.html'))
 const done=[]
 for(const date of dates){
  if(time<utc(date))continue
  const x=decode(date)
  done.push(x.file)
  if(fs.existsSync(x.file)){
   assert(get('sitemap.xml').includes(root+x.file)&&get('index.html').includes('href="'+x.file+'"'))
   continue
  }
  let home=get('index.html')
  const marker=x.group==='Insight'?'<div id="stories">':'<div class="grid" id="cards">'
  assert(home.includes(marker)&&!home.includes('href="'+x.file+'"'))
  home=home.replace(marker,()=>marker+card(x))
  const count=(home.match(/class="card" /g)||[]).length
  home=home.replace(/View all \d+ guides/g,'View all '+count+' guides')
  assert(graph.test(home))
  home=home.replace(graph,(_,raw)=>{
   const data=JSON.parse(raw),items=data['@graph'].find(v=>v['@type']==='ItemList').itemListElement
   items.push({'@type':'ListItem',position:items.length+1,name:x.title,url:root+x.file})
   return '<script type="application/ld+json">'+json(data)+'</script>'
  })
  files.set('index.html',home)
  const map=get('sitemap.xml')
  assert(map.includes('</urlset>')&&!map.includes(root+x.file))
  files.set('sitemap.xml',map.replace('</urlset>','  <url><loc>'+root+x.file+'</loc><lastmod>'+date+'</lastmod></url>\n</urlset>'))
  const [,paths,items]=home.match(search)
  const pathsList=JSON.parse(paths),index=JSON.parse(items)
  assert(pathsList.length===index.length&&!pathsList.includes(x.file))
  pathsList.unshift(x.file);index.unshift([x.tag,x.title,x.deck])
  assert(x.page.includes('rel="canonical" href="'+root+x.file+'"')&&!x.page.includes('noindex')&&x.page.includes('G-0XYNVPQSSD'))
  assert(JSON.parse(x.page.match(graph)[1]))
  const urls=Array.from(get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1])
  assert(urls.includes(root+x.file) && new Set(urls).size===urls.length)
  files.set('sitemap.txt',urls.join('\n')+'\n')
  files.set(x.file,x.page)
  pages.push(x.file)
  for(const p of pages){
   assert(search.test(get(p)))
   files.set(p,get(p).replace(search,()=> 'const paths='+json(pathsList)+',index='+json(index)+'\n'))
  }
  for(const [name,b64] of Object.entries(x.images)){
   assert(/^guide-[Jw]-\d+\.jpg$/.test(name)&&!fs.existsSync(name)&&x.page.includes('src="'+name+'"'))
   files.set(name,Buffer.from(b64,'base64'))
  }
  for(const m of x.page.matchAll(/(?:href|src)="([a-zA-Z0-9-]+\.(?:html|jpg|png))"/g))assert(files.has(m[1])||fs.existsSync(m[1]))
 }
 return {files,done}
}
if(preview){
 for(const [i,date] of dates.entries()){
  assert.equal(build(utc(date)-1).done.length,i)
  const {files,done}=build(utc(date))
  assert.equal(done.length,i+1)
  console.log('Checked release boundary',date,'cumulative pages',done.length)
  if(!process.env.GITHUB_ACTIONS && process.env.LOCAL_PREVIEW && i===3){
    for(const [f,v] of files)fs.writeFileSync(process.env.LOCAL_PREVIEW+'/'+f,v)
  }
 }
 console.log('Preview complete. No public changes.')
}else if(now>=utc(dates[0])&&now<Date.parse('2027-02-01T00:00:00Z')){
 const {files,done}=build(now)
 for(const [name,content] of files)fs.writeFileSync(name,content)
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'check='+done.at(-1)+'\n')
 console.log('Released pages to date:',done.length,'files changed:',files.size)
}
