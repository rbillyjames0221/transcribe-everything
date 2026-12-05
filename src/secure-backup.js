// TEB2: independent authenticated 1 MiB frames. Header is authenticated in every frame.
// The plaintext is the existing TEB1 archive; the password is never persisted.
const MAGIC=[84,69,66,50],HEADER=40,CHUNK=1048576,ITER=310000;
const bytes=s=>new TextEncoder().encode(s);
async function derive(pass,salt){
 const material=await crypto.subtle.importKey('raw',bytes(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITER,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function params(header,seq){
 const iv=new Uint8Array(12);iv.set(header.subarray(20,28));new DataView(iv.buffer).setUint32(8,seq,false);
 const additionalData=new Uint8Array(HEADER+4);additionalData.set(header);new DataView(additionalData.buffer).setUint32(HEADER,seq,false);
 return {name:'AES-GCM',iv,additionalData,tagLength:128};
}
export async function encryptBackup(blob,password,onProgress=()=>{}){
 if(typeof password!=='string'||password.length<12)throw Error('Use a password of at least 12 characters.');
 if(!Number.isSafeInteger(blob.size)||blob.size<1||Math.ceil(blob.size/CHUNK)>0xffffffff)throw Error('Unsupported backup size');
 const h=new Uint8Array(HEADER);h.set(MAGIC);h.set(crypto.getRandomValues(new Uint8Array(24)),4);
 const v=new DataView(h.buffer);v.setBigUint64(28,BigInt(blob.size),false);v.setUint32(36,CHUNK,false);
 const key=await derive(password,h.subarray(4,20));const parts=[h];
 for(let p=0,seq=0;p<blob.size;p+=CHUNK,seq++){
  const plain=await blob.slice(p,p+CHUNK).arrayBuffer();parts.push(await crypto.subtle.encrypt(params(h,seq),key,plain));onProgress(Math.min(1,(p+plain.byteLength)/blob.size));
 }
 return new Blob(parts,{type:'application/octet-stream'});
}
export async function decryptBackup(blob,password,onProgress=()=>{}){
 if(blob.size<HEADER+17)throw Error('Invalid encrypted backup.');
 const h=new Uint8Array(await blob.slice(0,HEADER).arrayBuffer());if(MAGIC.some((x,i)=>x!==h[i]))throw Error('Invalid encrypted backup format.');
 const v=new DataView(h.buffer),size=Number(v.getBigUint64(28,false)),chunk=v.getUint32(36,false);
 if(!Number.isSafeInteger(size)||size<1||chunk!==CHUNK||Math.ceil(size/chunk)>0xffffffff||blob.size!==HEADER+size+16*Math.ceil(size/chunk))throw Error('Invalid encrypted backup length.');
 const key=await derive(password,h.subarray(4,20));const parts=[];let pos=HEADER;
 try{for(let p=0,seq=0;p<size;p+=chunk,seq++){
  const n=Math.min(size-p,chunk)+16;const enc=await blob.slice(pos,pos+n).arrayBuffer();parts.push(await crypto.subtle.decrypt(params(h,seq),key,enc));pos+=n;onProgress(Math.min(1,(p+n-16)/size));
 }}catch{throw Error('Incorrect password or corrupted encrypted backup. No recordings were restored.');}
 return new Blob(parts,{type:'application/octet-stream'});
}
export async function backupKind(blob){return String.fromCharCode(...new Uint8Array(await blob.slice(0,4).arrayBuffer()));}
