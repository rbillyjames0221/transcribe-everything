import {rankSegments} from './core.js';
import * as db from './db.js';
export const cosine=(a,b)=>{let x=0;for(let i=0;i<Math.min(a.length,b.length);i++)x+=a[i]*b[i];return x;};
async function signature(segments){const b=new TextEncoder().encode(JSON.stringify(segments.map(s=>[s.id,s.text])));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');}
export async function semanticRank(records,query,engine,progress=()=>{},isCancelled=()=>false,backend='wasm'){
 const all=records.flatMap(r=>r.segments.map(s=>({...s,recordingId:r.id,recordingTitle:r.title})));
 const lexical=new Map(rankSegments(all,query,60).map((s,i)=>[s.id,1-i/60]));
 const [q]=await engine.call('embed',{texts:['query: '+query],backend});const best=[];
 for(let i=0;i<records.length;i++){
  if(isCancelled())throw Error('Search cancelled');
  const r=records[i],segments=r.segments.filter(s=>s.text.trim());if(!segments.length)continue;
  progress('Indexing '+(i+1)+' / '+records.length,i/records.length);
  const sig=await signature(segments),key='e5-v1:'+r.id;let cache=await db.setting(key);
  if(!cache||cache.sig!==sig||cache.vectors.length!==segments.length){
   const vectors=[];
   for(let p=0;p<segments.length;p+=16){if(isCancelled())throw Error('Search cancelled');const batch=segments.slice(p,p+16).map(s=>'passage: '+s.text.slice(0,1800));vectors.push(...await engine.call('embed',{texts:batch,backend}));}
   cache={sig,vectors};await db.setting(key,cache);
  }
  for(let j=0;j<segments.length;j++){const s=segments[j],score=cosine(q,cache.vectors[j]);if(!Number.isFinite(score))continue;best.push({...s,recordingId:r.id,recordingTitle:r.title,score:0.8*score+0.2*(lexical.get(s.id)||0)});}
 }
 return best.sort((a,b)=>b.score-a.score).slice(0,30);
}
