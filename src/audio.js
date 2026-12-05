import {RATE,pcm16,wavHeader} from './core.js';
import * as db from './db.js';
import {inspectWav,wavPCM} from './wav-import.js';
function deadline(promise,ms,message){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]).finally(()=>clearTimeout(timer));}
export class Recorder{
 constructor(id,onChunk,onError){this.id=id;this.onChunk=onChunk;this.onError=onError;this.queue=Promise.resolve();this.error=null;this.enabled=true;}
 accept(data){if(!data.length||this.error)return;this.queue=this.queue.then(()=>db.append(this.id,data)).then(r=>{if(r)this.onChunk(r,data)}).catch(e=>{this.error=e;this.pause();this.onError(e);});}
 // Compatible fallback for engines which cannot initialize an AudioWorklet.
 setupFallback(){
  let phase=0,sum=0,count=0,buffer=new Int16Array(RATE),i=0;
  this.flush=()=>{if(i){this.accept(buffer.slice(0,i));i=0;}};
  this.reset=()=>{phase=0;sum=0;count=0;};
  this.node=this.ctx.createScriptProcessor(4096,1,1);
  this.node.onaudioprocess=e=>{if(!this.enabled)return;const a=e.inputBuffer.getChannelData(0);for(let j=0;j<a.length;j++){sum+=a[j];count++;phase+=RATE;if(phase>=this.ctx.sampleRate){const v=Math.max(-1,Math.min(1,sum/count));buffer[i++]=Math.round(v*(v<0?32768:32767));phase-=this.ctx.sampleRate;sum=0;count=0;if(i===RATE)this.flush();}}};
 }
 async start(options={},context=null){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Microphone requires HTTPS or localhost and a supported browser.');
  try{
   this.ctx=context||new (window.AudioContext||window.webkitAudioContext)();
   this.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:options.enhance!==false,noiseSuppression:options.enhance!==false,autoGainControl:options.enhance!==false,...(options.deviceId?{deviceId:{exact:options.deviceId}}:{})}});
   this.source=this.ctx.createMediaStreamSource(this.stream);this.silent=this.ctx.createGain();this.silent.gain.value=0;
   try{
    if(!this.ctx.audioWorklet)throw Error('AudioWorklet unavailable');
    await deadline(this.ctx.audioWorklet.addModule(new URL('pcm-worklet.js',document.baseURI).href),8000,'Audio worklet initialization timed out');
    this.node=new AudioWorkletNode(this.ctx,'pcm-recorder');
    this.node.port.onmessage=e=>{if(e.data.type==='stopped'){this.stopped?.();return;}if(e.data.type==='pcm')this.accept(e.data.data);};
    this.node.onprocessorerror=()=>{this.error=Error('Audio processor interrupted. Stop to save captured audio.');this.onError(this.error);};
   }catch(e){console.warn('Using compatible microphone processor:',e.message);this.setupFallback();}
   for(const track of this.stream.getAudioTracks())track.onended=()=>this.onError(new Error('Microphone disconnected. Stop to save captured audio.'));
   this.source.connect(this.node);this.node.connect(this.silent);this.silent.connect(this.ctx.destination);
   await deadline(this.ctx.resume(),10000,'Audio context could not start. Allow microphone access and try again.');
  }catch(e){await this.close();throw e;}
 }
 pause(){this.enabled=false;this.node?.port?.postMessage('pause');this.flush?.();}
 async resume(){if(this.error)throw this.error;await deadline(this.ctx.resume(),10000,'Audio context could not resume.');this.reset?.();this.enabled=true;this.node?.port?.postMessage('resume');}
 async stop(){if(this.node?.port){await new Promise(resolve=>{const timer=setTimeout(resolve,1500);this.stopped=()=>{clearTimeout(timer);resolve()};this.node.port.postMessage('stop');});}else{this.enabled=false;this.flush?.();}await this.queue;await this.close();return this.error;}
 async close(){this.enabled=false;this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});this.node?.disconnect();this.source?.disconnect();if(this.ctx&&this.ctx.state!=='closed')await this.ctx.close().catch(()=>{});}
}
export async function importAudio(file,r,onProgress){
 const format=await inspectWav(file);if(format){if(!format.outputFrames)throw Error('No audio samples');for await(const pcm of wavPCM(file,format)){r=await db.append(r.id,pcm);onProgress(r.samples/format.outputFrames);}return r;}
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
