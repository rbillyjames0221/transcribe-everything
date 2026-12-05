import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';
import {PACKS} from './core.js';
const HEADER=8,MAX_HEADER=2*1024*1024;
const magic=[84,69,80,49];
const SPEAKER_PREFIX='https://huggingface.co/briox/diarization-js-community-1/resolve/7f02c43a14eff6d4dea0a4f8099f1ca48eb163b8/';
export function cacheFor(pack){return pack.kind==='speaker'?'te-speaker-v1':pack.kind==='vad'?'te-vad-v1':'transformers-cache';}
export function allowedURL(pack,key){
 try{
  const u=new URL(key);if(u.protocol!=='https:'||u.hostname!=='huggingface.co'||u.username||u.password||u.search||u.hash)return false;
  if(pack.kind==='speaker')return ['segmentation-3.0.onnx','embedding-resnet34.onnx','plda-params-vbx.json'].some(f=>key===SPEAKER_PREFIX+f);
  if(pack.kind==='vad')return key==='https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx';
  const prefix='/'+pack.model+'/resolve/';
  if(!u.pathname.startsWith(prefix))return false;
  const parts=u.pathname.slice(prefix.length).split('/');
  if(parts.length<2||!parts.every(x=>x&&/^[A-Za-z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..'))return false;
  return /\.(json|onnx|onnx_data|bin|txt|model|tiktoken)$/.test(parts.at(-1))||parts.at(-1).endsWith('.onnx_data_0');
 }catch{return false;}
}
async function hash(blob){const h=sha256.create(),reader=blob.stream().getReader();try{while(true){const {done,value}=await reader.read();if(done)break;h.update(value);}}finally{reader.releaseLock();}return bytesToHex(h.digest());}
export async function exportPack(pack,onProgress=()=>{}){
 const cache=await caches.open(cacheFor(pack)),keys=(await cache.keys()).filter(k=>allowedURL(pack,k.url));if(!keys.length)throw Error('No cached model files. Install the pack first.');
 const items=[],parts=[];
 for(let i=0;i<keys.length;i++){const r=await cache.match(keys[i]);if(!r?.ok)throw Error('Missing model artifact');const b=await r.blob();items.push({key:keys[i].url,size:b.size,sha256:await hash(b)});parts.push(b);onProgress((i+1)/keys.length);}
 const json=new TextEncoder().encode(JSON.stringify({version:1,pack:pack.id,model:pack.model??null,files:items}));if(json.length>MAX_HEADER)throw Error('Model archive header too large.');
 const h=new Uint8Array(HEADER);h.set(magic);new DataView(h.buffer).setUint32(4,json.length,true);
 return new Blob([h,json,...parts],{type:'application/octet-stream'});
}
export async function importPack(blob,onProgress=()=>{}){
 const h=new Uint8Array(await blob.slice(0,HEADER).arrayBuffer());if(h.length!==HEADER||magic.some((x,i)=>x!==h[i]))throw Error('Invalid model pack archive');
 const len=new DataView(h.buffer).getUint32(4,true);if(len<2||len>MAX_HEADER||HEADER+len>blob.size)throw Error('Invalid model pack header');
 const manifest=JSON.parse(await blob.slice(HEADER,HEADER+len).text()),pack=PACKS.find(p=>p.id===manifest.pack);
 if(manifest.version!==1||!pack||manifest.model!==(pack.model??null)||!Array.isArray(manifest.files)||!manifest.files.length||manifest.files.length>10000)throw Error('Unsupported model pack or outdated version');
 let offset=HEADER+len;const seen=new Set(),items=[];
 for(let i=0;i<manifest.files.length;i++){
  const f=manifest.files[i];if(!allowedURL(pack,f.key)||seen.has(f.key)||!Number.isSafeInteger(f.size)||f.size<1||offset+f.size>blob.size||!/^([a-f0-9]{64})$/.test(f.sha256))throw Error('Invalid model artifact entry');
  seen.add(f.key);const b=blob.slice(offset,offset+f.size);const digest=await hash(b);
  if(digest!==f.sha256)throw Error('Model archive checksum mismatch');
  if(pack.sha256&&f.key.endsWith('/onnx/model_quantized.onnx')&&digest!==pack.sha256)throw Error('Model does not match the trusted upstream hash');
  items.push({key:f.key,blob:b});offset+=f.size;onProgress((i+1)/manifest.files.length*0.8);
 }
 if(offset!==blob.size)throw Error('Invalid model archive length');
 const cache=await caches.open(cacheFor(pack));for(let i=0;i<items.length;i++){const f=items[i];await cache.put(f.key,new Response(f.blob,{headers:{'content-type':'application/octet-stream'}}));onProgress(0.8+0.2*(i+1)/items.length);}
 return pack;
}
