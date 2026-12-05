import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
// Generate proper PNG install icons without external image dependencies.
function crc(b){let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0}
function png(n){const rows=Buffer.alloc((n*3+1)*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const X=x/n*512,Y=y/n*512;let bright=false;[46,124,256,152,226,106,46].forEach((h,i)=>{if(Math.abs(X-(112+i*48))<13&&Math.abs(Y-256)<h/2)bright=true;});const p=y*(n*3+1)+1+x*3;rows.set(bright?[230,246,216]:[21,62,53],p);}const header=Buffer.alloc(13);header.writeUInt32BE(n,0);header.writeUInt32BE(n,4);header[8]=8;header[9]=2;function chunk(type,data){const h=Buffer.alloc(8),t=Buffer.from(type),c=Buffer.alloc(4);h.writeUInt32BE(data.length);t.copy(h,4);c.writeUInt32BE(crc(Buffer.concat([t,data])));return Buffer.concat([h,data,c]);}return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);}
for(const n of [192,512])await writeFile('dist/icon-'+n+'.png',png(n));
async function walk(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...await walk(p));else out.push(p);}return out;}
const paths=(await walk('dist')).filter(p=>!p.endsWith('/sw.js')).sort();
const h=createHash('sha256');for(const p of paths)h.update(await readFile(p));
const cache='te-shell-'+h.digest('hex').slice(0,16),urls=paths.map(p=>'./'+p.slice(5));
const sw=`const NAME=${JSON.stringify(cache)},FILES=${JSON.stringify(urls)};
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('te-shell-')&&k!==NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;if(e.request.mode==='navigate'){e.respondWith(caches.open(NAME).then(c=>c.match('./index.html')).then(r=>r||fetch(e.request)));return;}e.respondWith(caches.open(NAME).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));});
`;await writeFile('dist/sw.js',sw);
console.log('Offline shell: '+urls.length+' assets, '+cache);
