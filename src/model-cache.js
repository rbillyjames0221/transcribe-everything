import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';
import {PACKS} from './core.js';

export const MODEL_CACHE='transformers-cache';
const verified=new Set();
export function packForURL(key){const url=String(key);return PACKS.find(p=>p.model&&url.includes('/'+p.model+'/resolve/'));}
export async function checkArtifact(key,response){
 const url=String(key),pack=packForURL(url);
 if(!url.includes('.onnx')||!response)return;
 if(response.status!==200)throw Error('Incomplete model HTTP response ('+response.status+'). Reinstall the pack.');
 const h=sha256.create();let count=0,first=null;
 if(!response.body)throw Error('Model response has no data.');
 const reader=response.body.getReader();
 try{while(true){const {value,done}=await reader.read();if(done)break;if(!first)first=value;count+=value.byteLength;h.update(value);}}finally{reader.releaseLock();}
 if(count<1024||first?.[0]===60||new TextDecoder().decode(first?.subarray(0,24)).includes('version https://'))throw Error('Downloaded model is not a valid binary. Reinstall the pack.');
 const expected=pack?.sha256&&url.endsWith('/onnx/model_quantized.onnx')?pack.sha256:null;
 const digest=bytesToHex(h.digest());
 if(expected&&digest!==expected)throw Error('Model SHA-256 mismatch. Delete and reinstall this pack; the upstream file may have changed.');
}
export function modelCache(){
 return {
  async match(key){
   const cache=await caches.open(MODEL_CACHE);const r=await cache.match(key);
   if(!r)return undefined;
   const k=String(key);
   if(k.includes('.onnx')&&!verified.has(k)){
    try{await checkArtifact(k,r.clone());verified.add(k);}catch(err){await cache.delete(key);throw err;}
   }
   return r;
  },
  async put(key,response){
   const cache=await caches.open(MODEL_CACHE);const k=String(key);
   if(k.includes('.onnx')){await checkArtifact(k,response.clone());verified.add(k);}
   await cache.put(key,response);
  }
 };
}
