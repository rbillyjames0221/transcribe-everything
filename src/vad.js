import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';
const URL='https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx';
const SHA='a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808';
let session=null;
export async function releaseVad(){if(session){await session.release();session=null;}}
export async function loadVad(ort,download,progress=()=>{}){
 if(session)return session;
 const cache=await caches.open('te-vad-v1');let r=await cache.match(URL);
 if(!r){if(!download)throw Error('Install the speech detection pack first.');progress('Downloading Silero speech detection');r=await fetch(URL);if(!r.ok||r.status!==200)throw Error('Speech detector download failed');}
 const data=new Uint8Array(await r.arrayBuffer());if(bytesToHex(sha256(data))!==SHA){await cache.delete(URL);throw Error('Speech detector checksum failed. Reinstall the pack.');}
 if(download)await cache.put(URL,new Response(data,{headers:{'Content-Type':'application/octet-stream'}}));
 session=await ort.InferenceSession.create(data,{executionProviders:['wasm']});
 return session;
}
export async function speechProbability(ort,audio,download=false){
 const s=await loadVad(ort,download);let state=new ort.Tensor('float32',new Float32Array(256),[2,1,128]),context=new Float32Array(64);
 const sr=new ort.Tensor('int64',BigInt64Array.of(16000n),[]);let consecutive=0,max=0,frames=0;
 try{for(let pos=0;pos<audio.length;pos+=512){
  const frame=new Float32Array(576);frame.set(context);frame.set(audio.subarray(pos,pos+512),64);context=frame.slice(512);
  const input=new ort.Tensor('float32',frame,[1,576]);let out;
  try{out=await s.run({input,state,sr});}finally{input.dispose();}
  state.dispose();state=out.stateN;const p=Number(out.output.data[0]);out.output.dispose();max=Math.max(max,p);frames++;
  if(p>=0.45)consecutive++;else consecutive=0;
  if(consecutive>=3)return {speech:true,probability:max,frames};
 }}finally{state.dispose();sr.dispose();}
 return {speech:false,probability:max,frames};
}
