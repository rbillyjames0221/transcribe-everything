import {newRecording,splitText,uid} from './core.js';
const MAX=128*1024*1024;
const normalize=s=>String(s).replace(/\r\n/g,'\n').replace(/\u0000/g,'').trim();
export function isDocument(file){return /\.(pdf|docx|txt|md|markdown|csv)$/i.test(file.name||'');}
export function makeDocument(title,pages,language='auto',kind='text'){
 const r=newRecording(title,language);r.kind='document';r.status='document';r.sourceType=kind;
 let index=0;
 r.segments=pages.flatMap((p,i)=>splitText(normalize(p),1600).filter(t=>t.trim()).map((t,j)=>({id:uid(),start:index++,end:index,text:t,speaker:'',sourceLabel:kind==='pdf'?'Page '+(i+1)+(j?' · part '+(j+1):''):'Section '+(index)})));
 if(!r.segments.length)throw Error('No extractable text. Scanned PDFs require OCR, which is not included.');
 return r;
}
export async function readDocument(file,language,onProgress=()=>{}){
 if(file.size>MAX)throw Error('Document exceeds the 128 MB import safety limit.');
 const ext=(file.name.match(/\.([^.]+)$/)||[])[1]?.toLowerCase(),title=file.name.replace(/\.[^.]+$/,'');
 if(ext==='pdf'){
  const [pdf,worker]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);pdf.GlobalWorkerOptions.workerSrc=worker.default;
  const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:true,useWorkerFetch:false});
  try{const doc=await task.promise,pages=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const text=await page.getTextContent();pages.push(text.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join(''));page.cleanup();onProgress(i/doc.numPages);}return makeDocument(title,pages,language,'pdf');}finally{await task.destroy();}
 }
 if(ext==='docx'){
  const {unzipSync,strFromU8}=await import('fflate');const zip=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>f.name==='word/document.xml'&&f.originalSize<=20*1024*1024});
  if(!zip['word/document.xml'])throw Error('Word document text is missing or exceeds safety limits.');
  const xml=new DOMParser().parseFromString(strFromU8(zip['word/document.xml']),'application/xml');if(xml.querySelector('parsererror'))throw Error('Invalid Word document XML');
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const paragraphs=[...xml.getElementsByTagNameNS(ns,'p')].map(p=>[...p.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join(''));
  onProgress(1);return makeDocument(title,[paragraphs.join('\n')],language,'docx');
 }
 if(file.size>20*1024*1024)throw Error('Text document exceeds 20 MB.');
 const text=await file.text();onProgress(1);return makeDocument(title,[text],language,'text');
}
