// AudioWorklet executes off the UI thread. Emit one-second, mono 16 kHz PCM chunks.
// Integrating source frames gives a basic anti-alias box filter when downsampling.
class PCMRecorder extends AudioWorkletProcessor{
 constructor(){super();this.enabled=true;this.buffer=new Int16Array(16000);this.i=0;this.phase=0;this.sum=0;this.count=0;this.port.onmessage=e=>{if(e.data==='pause'){this.enabled=false;this.flush();}if(e.data==='resume'){this.phase=0;this.sum=0;this.count=0;this.enabled=true;}if(e.data==='stop'){this.enabled=false;this.flush();this.port.postMessage({type:'stopped'});}};}
 emit(v){this.buffer[this.i++]=Math.round(Math.max(-1,Math.min(1,v))*(v<0?32768:32767));if(this.i===this.buffer.length)this.flush();}
 flush(){if(!this.i)return;const a=this.buffer.slice(0,this.i);this.port.postMessage({type:'pcm',data:a},[a.buffer]);this.i=0;}
 process(inputs){const channels=inputs[0];if(!this.enabled||!channels?.length)return true;
 for(let i=0;i<channels[0].length;i++){let v=0;for(const c of channels)v+=c[i]/channels.length;this.sum+=v;this.count++;this.phase+=16000;if(this.phase>=sampleRate){this.emit(this.sum/this.count);this.phase-=sampleRate;this.sum=0;this.count=0;}}
 return true;}
}
registerProcessor('pcm-recorder',PCMRecorder);
