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
  const data=pcm.buffer.slice(pcm.byteOffset,pcm.byteOffset+pcm.byteLength);
  await req(audio.add({id,seq:r.nextSeq,start:r.samples,length:pcm.length,data}));
  r.samples+=pcm.length;r.nextSeq++;r.updated=Date.now();await req(records.put(r));return r;
 });
}
export const chunk=(id,seq)=>tx(['audio'],'readonly',t=>req(t.objectStore('audio').get([id,seq])));
export async function readRange(r,start,end){
 const a=new Float32Array(Math.max(0,end-start));let seq=Math.max(0,Math.floor(start/16000)-1);
 // Chunks can be short after pause. Locate correct starting chunk using a binary search.
 let lo=0,hi=r.nextSeq;
 while(lo<hi){const mid=Math.floor((lo+hi)/2),c=await chunk(r.id,mid);if(!c)throw new Error('Missing recording chunk');if(c.start+c.length<=start)lo=mid+1;else hi=mid;}
 for(seq=lo;seq<r.nextSeq;seq++){const c=await chunk(r.id,seq);if(!c)throw new Error('Missing recording chunk');if(c.start>=end)break;const p=new Int16Array(c.data),from=Math.max(0,start-c.start),to=Math.min(c.length,end-c.start);for(let i=from;i<to;i++)a[c.start+i-start]=p[i]/32768;}
 return a;
}
export async function remove(id){return tx(['audio','recordings','settings'],'readwrite',async t=>{const a=t.objectStore('audio');const keys=await req(a.index('recording').getAllKeys(id));for(const key of keys)a.delete(key);t.objectStore('recordings').delete(id);t.objectStore('settings').delete('e5-v1:'+id);});}
export async function wavParts(r){const parts=[];for(let i=0;i<r.nextSeq;i++){const c=await chunk(r.id,i);if(!c)throw new Error('Missing recording chunk');parts.push(c.data);}return parts;}
export async function recover(){const records=await list();for(const r of records){if(r.status==='recording'||r.status==='importing'){r.status='recovered';await save(r);}if(r.status==='transcribing'){r.status='partial';await save(r);}}}

export async function patch(id,patch){return tx(['recordings'],'readwrite',async t=>{const store=t.objectStore('recordings'),r=await req(store.get(id));if(!r)throw new Error('Recording not found');const value={...r,...(typeof patch==='function'?patch(r):patch),updated:Date.now()};await req(store.put(value));return value;});}
