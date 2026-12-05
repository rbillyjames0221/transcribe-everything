import {RATE,newRecording,pcm16,uid,fmt,wavHeader} from './core.js';
import * as db from './db.js';
import {decodeChunk} from './audio-codec.js';

export function validateRange(start,end,duration){
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+0.001||end<=start)throw Error('Choose a valid start and end within the recording.');
 return [Math.round(start*RATE),Math.min(Math.round(duration*RATE),Math.round(end*RATE))];
}
export function mapSegments(segments,sourceStart,sourceEnd,targetStart){
 return segments.filter(s=>s.start>=sourceStart&&s.end<=sourceEnd&&s.end>s.start).map(s=>({...s,id:uid(),start:s.start-sourceStart+targetStart,end:s.end-sourceStart+targetStart,...(s.words?{words:s.words.map(w=>({...w,start:w.start-sourceStart+targetStart,end:w.end-sourceStart+targetStart}))}:{})}));
}
export async function audioPeaks(recording,bins=160){
 if(!recording.samples)return [];
 const result=new Float32Array(bins);
 // Each chunk is at most 1 second. Compute peaks without holding full audio in memory.
 for(let i=0;i<recording.nextSeq;i++){
  const c=await db.chunk(recording.id,i);if(!c)throw Error('Missing audio chunk');
  const a=decodeChunk(c);
  for(let j=0;j<a.length;j+=4){const b=Math.min(bins-1,Math.floor((c.start+j)*bins/recording.samples));result[b]=Math.max(result[b],Math.abs(a[j])/32768);}
 }
 return [...result];
}
export async function editAudio({sources,title,normalize=false,silence=false,onProgress=()=>{},isCancelled=()=>false}){
 if(!sources.length)throw Error('Choose at least one recording.');
 const r=newRecording(title,sources[0].recording.language,sources[0].recording.model);r.status='importing';r.folder=sources[0].recording.folder||'';r.notes='Non-destructive audio edit. Original recordings retained.';
 let total=0,done=0,peak=0,processed=0,segments=[],bookmarks=[];
 const ranges=sources.map(x=>{const [a,b]=validateRange(x.start,x.end,x.recording.samples/RATE);total+=b-a;return {...x,a,b};});
 await db.save(r);
 try{
 if(normalize){for(const x of ranges)for(let p=x.a;p<x.b;p+=RATE*10){if(isCancelled())throw Error('Cancelled');const a=await db.readRange(x.recording,p,Math.min(x.b,p+RATE*10));for(const v of a)peak=Math.max(peak,Math.abs(v));}}
 const gain=normalize&&peak>0?Math.min(8,0.95/peak):1;
 for(const x of ranges){
  const targetStart=processed/RATE;
  if(!silence){segments.push(...mapSegments(x.recording.segments,x.a/RATE,x.b/RATE,targetStart));bookmarks.push(...x.recording.bookmarks.filter(v=>v>=x.a/RATE&&v<=x.b/RATE).map(v=>v-x.a/RATE+targetStart));}
  for(let p=x.a;p<x.b;p+=RATE){
   if(isCancelled())throw Error('Cancelled');
   const a=await db.readRange(x.recording,p,Math.min(x.b,p+RATE));
   const rms=Math.sqrt(a.reduce((n,v)=>n+v*v,0)/Math.max(1,a.length));done+=a.length;
   if(!silence||rms>=0.004){if(gain!==1)for(let i=0;i<a.length;i++)a[i]*=gain;await db.append(r.id,pcm16(a));processed+=a.length;}
   onProgress(done/Math.max(1,total));
  }
 }
 const partialCoverage=silence||ranges.some(x=>x.recording.status!=='transcribed'||x.recording.segments.some(s=>s.start<x.a/RATE&&s.end>x.a/RATE||s.start<x.b/RATE&&s.end>x.b/RATE));
 return await db.patch(r.id,{status:segments.length&&!partialCoverage?'transcribed':'recorded',segments,bookmarks,checkpoint:segments.length&&!partialCoverage?processed/RATE:0,transcriptModel:r.model,transcriptLanguage:r.language});
 }catch(err){await db.patch(r.id,{status:'recovered',notes:'Audio edit stopped; partial copy retained. Original unchanged.'});throw err;}
}
export async function rangeWav(r,start,end,onProgress=()=>{}){
 const [a,b]=validateRange(start,end,r.samples/RATE),parts=[wavHeader(b-a)];
 for(let p=a;p<b;p+=RATE*10){parts.push(pcm16(await db.readRange(r,p,Math.min(b,p+RATE*10))).buffer);onProgress((Math.min(b,p+RATE*10)-a)/(b-a));}
 return new Blob(parts,{type:'audio/wav'});
}
