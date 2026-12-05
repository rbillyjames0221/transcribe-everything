import {RATE,pcm16} from './core.js';
const four=(v,o)=>String.fromCharCode(v.getUint8(o),v.getUint8(o+1),v.getUint8(o+2),v.getUint8(o+3));
export async function inspectWav(blob){
 if(blob.size<12)return null;
 const head=new DataView(await blob.slice(0,12).arrayBuffer());if(four(head,0)!=='RIFF'||four(head,8)!=='WAVE')return null;
 let fmt=null,data=null,offset=12;
 for(let n=0;n<4096&&offset+8<=blob.size;n++){
  const v=new DataView(await blob.slice(offset,offset+8).arrayBuffer()),name=four(v,0),size=v.getUint32(4,true),start=offset+8;
  if(start+size>blob.size)throw Error('Truncated WAV chunk: '+name);
  if(name==='fmt '&&size>=16){
   const f=new DataView(await blob.slice(start,start+Math.min(size,40)).arrayBuffer());let code=f.getUint16(0,true);
   if(code===0xfffe&&f.byteLength>=40)code=f.getUint16(24,true);
   fmt={code,channels:f.getUint16(2,true),rate:f.getUint32(4,true),align:f.getUint16(12,true),bits:f.getUint16(14,true)};
  }
  if(name==='data'&&!data)data={offset:start,bytes:size};
  if(fmt&&data)break;offset=start+size+(size&1);
 }
 if(!fmt||!data)throw Error('WAV has no supported format or data chunk');
 if(![1,3].includes(fmt.code)||(fmt.code===3&&fmt.bits!==32)||![8,16,24,32].includes(fmt.bits)||fmt.channels<1||fmt.channels>8||fmt.rate<8000||fmt.rate>192000||fmt.align!==fmt.channels*fmt.bits/8)return null;
 const frames=Math.floor(data.bytes/fmt.align);return {...fmt,...data,frames,outputFrames:Math.floor(frames*RATE/fmt.rate)};
}
function sample(v,o,f){
 if(f.code===3){const x=v.getFloat32(o,true);return Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0;}
 switch(f.bits){case 8:return (v.getUint8(o)-128)/128;case 16:return v.getInt16(o,true)/32768;case 24:{let x=v.getUint8(o)|(v.getUint8(o+1)<<8)|(v.getUint8(o+2)<<16);if(x&0x800000)x-=0x1000000;return x/8388608;}case 32:return v.getInt32(o,true)/2147483648;}
}
export async function* wavPCM(blob,f){
 const stride=f.rate/RATE,bytes=f.bits/8;
 for(let pos=0;pos<f.outputFrames;pos+=RATE){
  const n=Math.min(RATE,f.outputFrames-pos),first=Math.floor(pos*stride),last=Math.min(f.frames,Math.ceil((pos+n)*stride)+1);
  const v=new DataView(await blob.slice(f.offset+first*f.align,f.offset+last*f.align).arrayBuffer()),out=new Float32Array(n);
  const mono=i=>{i=Math.max(0,Math.min(last-first-1,i));let s=0;for(let c=0;c<f.channels;c++)s+=sample(v,i*f.align+c*bytes,f);return s/f.channels;};
  for(let i=0;i<n;i++){
   const src=(pos+i)*stride-first,k=Math.floor(src),frac=src-k;
   if(stride>1){const end=src+stride;let sum=0,weight=0;for(let j=k;j<Math.ceil(end);j++){const w=Math.max(0,Math.min(end,j+1)-Math.max(src,j));sum+=mono(j)*w;weight+=w;}out[i]=sum/Math.max(1e-6,weight);}
   else out[i]=mono(k)*(1-frac)+mono(k+1)*frac;
  }
  yield pcm16(out);
 }
}
