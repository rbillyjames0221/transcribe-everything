export class Engine{
 constructor(progress){this.progress=progress;this.pending=null;}
 call(action,data={},transfer=[]){
  if(this.pending)return Promise.reject(new Error('An AI task is already running'));
  if(!this.worker){
   this.worker=new Worker(new URL('./inference.worker.js',import.meta.url),{type:'module'});
   this.worker.onmessage=e=>{const m=e.data;if(!this.pending||m.id!==this.pending.id)return;if(m.type==='progress'){this.progress(m.text,m.value);return;}const p=this.pending;this.pending=null;m.type==='error'?p.reject(new Error(m.error)):p.resolve(m.result);};
   this.worker.onerror=e=>{const p=this.pending;this.pending=null;this.worker?.terminate();this.worker=null;p?.reject(new Error(e.message||'AI worker failed'));};
  }
  return new Promise((resolve,reject)=>{const id=crypto.randomUUID();this.pending={id,resolve,reject};try{this.worker.postMessage({id,action,...data},transfer);}catch(e){this.pending=null;reject(e)}});
 }
 cancel(){this.worker?.terminate();this.worker=null;const p=this.pending;this.pending=null;p?.reject(new Error('Task cancelled'));}
}
