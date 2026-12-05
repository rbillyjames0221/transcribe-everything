// Independent IMA ADPCM blocks: 4-byte header plus 4 bits per sample.
// Existing PCM chunks remain backward compatible. Compact mode is optional and lossy.
const STEP=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
const INDEX=[-1,-1,-1,-1,2,4,6,8,-1,-1,-1,-1,2,4,6,8];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function advance(code,p,index){
 const step=STEP[index];let delta=step>>3;if(code&4)delta+=step;if(code&2)delta+=step>>1;if(code&1)delta+=step>>2;
 return [clamp(p+((code&8)?-delta:delta),-32768,32767),clamp(index+INDEX[code],0,88)];
}
export function encodeIMA(samples){
 if(!samples.length)throw Error('Empty PCM block');
 const out=new Uint8Array(4+Math.ceil((samples.length-1)/2));let predictor=samples[0],index=0;
 const maxDelta=Math.abs((samples[1]??predictor)-predictor);while(index<88&&STEP[index]<maxDelta/2)index++;
 new DataView(out.buffer).setInt16(0,predictor,true);out[2]=index;
 for(let i=1;i<samples.length;i++){
  let d=samples[i]-predictor,code=d<0?8:0;d=Math.abs(d);const step=STEP[index];
  if(d>=step){code|=4;d-=step;}if(d>=step/2){code|=2;d-=step/2;}if(d>=step/4)code|=1;
  [predictor,index]=advance(code,predictor,index);const p=4+((i-1)>>1);out[p]|=code<<(((i-1)&1)*4);
 }
 return out.buffer;
}
export function decodeIMA(data,length){
 if(!Number.isSafeInteger(length)||length<1||data.byteLength!==4+Math.ceil((length-1)/2))throw Error('Invalid compact audio block');
 const b=new Uint8Array(data),view=new DataView(data),out=new Int16Array(length);let predictor=view.getInt16(0,true),index=b[2];if(index>88)throw Error('Invalid ADPCM index');
 out[0]=predictor;for(let i=1;i<length;i++){const code=(b[4+((i-1)>>1)]>>(((i-1)&1)*4))&15;[predictor,index]=advance(code,predictor,index);out[i]=predictor;}
 return out;
}
export function decodeChunk(c){if(c.codec==='ima')return decodeIMA(c.data,c.length);const a=new Int16Array(c.data);if(a.length!==c.length)throw Error('Invalid PCM block');return a;}
