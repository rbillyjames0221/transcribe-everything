import {encodeIMA,decodeChunk} from './audio-codec.js';
const NAME='transcribe-everything-v1';
let pending;
function db(){return pending??=new Promise((resolve,reject)=>{
 const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('recordings',{keyPath:'id'});const a=d.createObjectStore('audio',{keyPath:['id','seq']});a.createIndex('recording','id');d.createObjectStore('settings');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function tx(names,mode,fn){
 const d=await db(),t=d.transaction(names,mode);
 const done=new Promise((res,rej)=>{t.oncomplete=res;t.onabort=()=>rej(t.error||new Error('Storage transaction aborted'));t.onerror=()=>rej(t.error);});
 try{const value=await fn(t);await done;return value;}catch(e){try{t.abort()}catch{};await done.catch(()=>{});throw e;}
}
export const list=()=>tx(['recordings'],'readonly',t=>req(t.objectStore('recordings').getAll()));
export const get=id=>tx(['recordings'],'readonly',t=>req(t.objectStore('recordings').get(id)));
export const save=r=>tx(['recordings'],'readwrite',t=>req(t.objectStore('recordings').put({...r,updated:Date.now()})));
export const setting=(key,value)=>value===undefined?tx(['settings'],'readonly',t=>req(t.objectStore('settings').get(key))):tx(['settings'],'readwrite',t=>req(t.objectStore('settings').put(value,key)));
export async function append(id,pcm,expectedSeq=null){
 return tx(['recordings','audio'],'readwrite',async t=>{
  const records=t.objectStore('recordings'),audio=t.objectStore('audio'),r=await req(records.get(id));if(!r)throw new Error('Recording missing');
  if(expectedSeq!==null){if(expectedSeq<r.nextSeq)return r;if(expectedSeq!==r.nextSeq)throw new Error('Native audio sequence mismatch');}
  const codec=r.storageCodec==='ima'&&pcm.length>=32?'ima':'pcm';
  const data=codec==='ima'?encodeIMA(pcm):pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.byteLength);
  await req(audio.add({id,seq:r.nextSeq,start:r.samples,length:pcm.length,data,codec}));
  r.storedBytes=(r.storedBytes??r.samples*2)+data.byteLength;
  r.samples+=pcm.length;r.nextSeq++;r.updated=Date.now();await req(records.put(r));return r;
 });
}
export const chunk=(id,seq)=>tx(['audio'],'readonly',t=>req(t.objectStore('audio').get([id,seq])));
export async function readRange(r,start,end){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>r.samples)throw Error('Invalid audio range');
 const a=new Float32Array(end-start);if(!a.length)return a;
 return tx(['audio'],'readonly',async t=>{
  const store=t.objectStore('audio');let lo=0,hi=r.nextSeq;
  while(lo<hi){const mid=Math.floor((lo+hi)/2),c=await req(store.get([r.id,mid]));if(!c)throw Error('Missing recording chunk');if(c.start+c.length<=start)lo=mid+1;else hi=mid;}
  if(lo>=r.nextSeq)throw Error('Audio range missing');
  let copied=0;
  await new Promise((resolve,reject)=>{
   const q=store.openCursor(IDBKeyRange.bound([r.id,lo],[r.id,r.nextSeq-1]));
   q.onerror=()=>reject(q.error);q.onsuccess=()=>{try{
    const cursor=q.result;if(!cursor||cursor.value.start>=end){resolve();return;}
    const c=cursor.value,p=decodeChunk(c),from=Math.max(0,start-c.start),to=Math.min(c.length,end-c.start);
    for(let i=from;i<to;i++){a[c.start+i-start]=p[i]/32768;copied++;}
    cursor.continue();
   }catch(e){reject(e);}};
  });
  if(copied!==a.length)throw Error('Incomplete audio range');return a;
 });
}
export async function remove(id){return tx(['audio','recordings','settings'],'readwrite',async t=>{const a=t.objectStore('audio');const keys=await req(a.index('recording').getAllKeys(id));for(const key of keys)a.delete(key);t.objectStore('recordings').delete(id);t.objectStore('settings').delete('e5-v1:'+id);});}
export async function wavParts(r){const parts=[];for(let p=0;p<r.nextSeq;p+=128){const batch=await tx(['audio'],'readonly',t=>req(t.objectStore('audio').getAll(IDBKeyRange.bound([r.id,p],[r.id,Math.min(r.nextSeq-1,p+127)]))));if(batch.length!==Math.min(128,r.nextSeq-p))throw Error('Missing audio chunks');parts.push(new Blob(batch.map(c=>decodeChunk(c).buffer)));}return parts;}
export async function recover(){const records=await list();for(const r of records){if(r.status==='recording'||r.status==='importing'){r.status='recovered';await save(r);}if(r.status==='transcribing'){r.status='partial';await save(r);}}}

export async function patch(id,patch){return tx(['recordings'],'readwrite',async t=>{const store=t.objectStore('recordings'),r=await req(store.get(id));if(!r)throw new Error('Recording not found');const value={...r,...(typeof patch==='function'?patch(r):patch),updated:Date.now()};await req(store.put(value));return value;});}
