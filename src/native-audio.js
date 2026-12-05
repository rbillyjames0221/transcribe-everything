import {Capacitor,registerPlugin} from '@capacitor/core';
import * as db from './db.js';
const native=registerPlugin('TERecorder');
export const nativeRecording=()=>Capacitor.isNativePlatform();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function decode(data){const b=atob(data),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);if(a.length%2)throw Error('Invalid PCM chunk');return new Int16Array(a.buffer);}
export class NativeRecorder {
 constructor(id,onChunk,onError){this.id=id;this.onChunk=onChunk;this.onError=onError;this.running=false;this.pending=null;this.reported=false;}
 async status(){return native.status({id:this.id});}
 async awaitState(states,ms=12000){const end=Date.now()+ms;let s;while(Date.now()<end){s=await this.status();if(states.includes(s.state))return s;await sleep(100);}throw Error('Native microphone did not reach the requested state. Retry Stop if needed.');}
 async start(options={}){
  if(!Capacitor.isPluginAvailable('TERecorder'))throw Error('Native recorder is not available in this build.');
  try{await native.start({id:this.id,enhance:options.enhance!==false});const s=await this.awaitState(['recording','error']);if(s.state==='error')throw Error(s.error||'Native recording failed');}catch(e){await native.stop({id:this.id}).catch(()=>{});throw e;}
  this.running=true;this.timer=setInterval(()=>this.poll(),650);await this.poll();
 }
 async drain(max=120){
  let r=await db.get(this.id);
  for(let i=0;i<max;i++){
   const seq=r.nextSeq;const part=await native.read({id:this.id,seq});if(!part.found)return false;
   const a=decode(part.data);r=await db.append(this.id,a,seq);
   try{await native.ack({id:this.id,seq});}catch{}
   this.onChunk?.(r,a);
  }return true;
 }
 async poll(){
  if(this.pending)return this.pending;
  this.pending=(async()=>{try{
   await this.drain();
   const s=await this.status();if(s.state==='error'&&!this.reported){this.reported=true;this.onError?.(Error(s.error||'Native recording interrupted.'));}
   if(s.state==='paused'&&!this.userPaused&&!this.reported){this.reported=true;this.onError?.(Error('Recording interrupted or paused by the system. Resume when ready.'));}
   if(s.state==='stopped'&&this.running&&!this.reported){this.reported=true;this.onError?.(Error('Recording was stopped by the system or notification. Tap Stop & save.'));}
  }catch(e){this.onError?.(e);if(!this.reported){this.reported=true;await native.pause({id:this.id}).catch(()=>{});}}})();
  try{await this.pending;}finally{this.pending=null;}
 }
 async pause(){this.userPaused=true;await native.pause({id:this.id});await this.awaitState(['paused','stopped','error']);await this.poll();}
 async resume(){this.userPaused=false;await native.resume({id:this.id});const s=await this.awaitState(['recording','error','stopped']);if(s.state!=='recording')throw Error(s.error||'Native recording is no longer active.');this.reported=false;}
 async stop(){
  await native.stop({id:this.id});const s=await this.awaitState(['stopped','error']);
  this.running=false;clearInterval(this.timer);if(this.pending)await this.pending;
  while(await this.drain(120)){} // process committed chunks, not an unbounded in-memory audio file
  return s.state==='error'?Error(s.error||'Recording interrupted'):null;
 }
 async recover(){
  const s=await this.status();if(!['stopped','error'].includes(s.state)){await native.stop({id:this.id});await this.awaitState(['stopped','error']);}
  while(await this.drain(120)){}
 }
}
export async function recoverNative(){
 if(!nativeRecording()||!Capacitor.isPluginAvailable('TERecorder'))return;
 for(const r of await db.list())if(r.native&&r.status==='recovered'){try{await new NativeRecorder(r.id).recover();}catch(e){console.warn('Native capture recovery:',e.message);}}
}
