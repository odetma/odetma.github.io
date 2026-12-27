const fs=require('node:fs'), assert=require('node:assert/strict')
function completeVideo(v){
 const id=new URL(v.url).searchParams.get('v')
 assert(/^[A-Za-z0-9_-]{11}$/.test(id))
 const [,m,s]=v.duration.match(/^PT(\d+)M(\d+)S$/)
 const seconds=60*Number(m)+Number(s)
 v.embedUrl='https://www.youtube.com/embed/'+id
 v.hasPart.forEach((clip,i)=>{
  const end=v.hasPart[i+1]?.startOffset??seconds
  assert(Number.isInteger(clip.startOffset)&&clip.startOffset>=0&&clip.startOffset<end&&end<=seconds)
  if(clip.endOffset!=null)assert.equal(clip.endOffset,end)
  clip.endOffset=end
 })
 return v
}
function correctPage(page){
 return page.replace(/(<script type="application\/ld\+json">)(.*?)(<\/script>)/g,(all,start,raw,end)=>{
  if(!raw.includes('VideoObject'))return all
  const data=JSON.parse(raw)
  for(const v of data['@graph'].filter(x=>x['@type']==='VideoObject'))completeVideo(v)
  return start+JSON.stringify(data).replaceAll('<','\\u003c')+end
 })
}
module.exports={completeVideo,correctPage}
