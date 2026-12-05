import {RATE,pcm16,wavHeader} from './core.js';
import * as db from './db.js';
export class Recorder{
 constructor(id,onChunk,onError){this.id=id;this.onChunk=onChunk;this.onError=onError;this.queue=Promise.resolve();this.error=null;}
 async start(options={}){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Microphone requires HTTPS or localhost and a supported browser.');
  try{
   this.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:options.enhance!==false,noiseSuppression:options.enhance!==false,autoGainControl:options.enhance!==false,...(options.deviceId?{deviceId:{exact:options.deviceId}}:{})}});
   this.ctx=new (window.AudioContext||window.webkitAudioContext)();
   if(!this.ctx.audioWorklet)throw new Error('AudioWorklet not supported on this device.');
   await this.ctx.audioWorklet.addModule(new URL('pcm-worklet.js',document.baseURI).href);
   this.source=this.ctx.createMediaStreamSource(this.stream);
   this.node=new AudioWorkletNode(this.ctx,'pcm-recorder');this.silent=this.ctx.createGain();this.silent.gain.value=0;
   this.node.port.onmessage=e=>{if(e.data.type==='stopped'){this.stopped?.();return;}if(e.data.type!=='pcm'||this.error)return;const data=e.data.data;this.queue=this.queue.then(()=>db.append(this.id,data)).then(r=>{if(r)this.onChunk(r,data)}).catch(e=>{this.error=e;this.node.port.postMessage('pause');this.onError(e);});};
   for(const track of this.stream.getAudioTracks())track.onended=()=>this.onError(new Error('Microphone disconnected. Stop to save captured audio.'));
   this.source.connect(this.node);this.node.connect(this.silent);this.silent.connect(this.ctx.destination);await this.ctx.resume();
  }catch(e){await this.close();throw e;}
 }
 pause(){this.node?.port.postMessage('pause');}
 async resume(){await this.ctx.resume();this.node?.port.postMessage('resume');}
 async stop(){if(this.node){await new Promise(resolve=>{const timer=setTimeout(resolve,1500);this.stopped=()=>{clearTimeout(timer);resolve()};this.node.port.postMessage('stop');});}await this.queue;await this.close();return this.error;}
 async close(){this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});this.node?.disconnect();this.source?.disconnect();if(this.ctx&&this.ctx.state!=='closed')await this.ctx.close().catch(()=>{});}
}
export async function importAudio(file,r,onProgress){
 // Browser decoders support common audio containers and some video audio tracks.
 // Decode is bounded by device RAM; large imported files may require external splitting.
 const ctx=new (window.AudioContext||window.webkitAudioContext)();
 try{
  const decoded=await ctx.decodeAudioData(await file.arrayBuffer());if(!decoded.length)throw new Error('No audio track');
  const rate=decoded.sampleRate;const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i));const total=Math.floor(decoded.length*RATE/rate);
  for(let pos=0;pos<total;pos+=RATE){const n=Math.min(RATE,total-pos),out=new Float32Array(n);
   for(let i=0;i<n;i++){const f=(pos+i)*rate/RATE,l=Math.floor(f),p=f-l;let sum=0;for(const c of channels)sum+=c[l]*(1-p)+(c[Math.min(l+1,c.length-1)]||0)*p;out[i]=sum/channels.length;}
   r=await db.append(r.id,pcm16(out));onProgress(r.samples/total);
  }
  return r;
 }finally{await ctx.close();}
}
export async function wavBlob(r){return new Blob([wavHeader(r.samples),...await db.wavParts(r)],{type:'audio/wav'});}
