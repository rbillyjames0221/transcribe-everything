import {Capacitor} from '@capacitor/core';
import {fmt,uid,sourceRef} from './core.js';
export async function saveFile(blob,name){
 if(Capacitor.isNativePlatform()){
  const [{Filesystem,Directory},{Share}]=await Promise.all([import('@capacitor/filesystem'),import('@capacitor/share')]);
  const path='exports/'+uid()+'/'+name.replace(/[\\/]/g,'_');
  // Bridge fixed-sized parts instead of building a huge base64 copy of the whole file.
  const chunkSize=1024*1024;
  for(let pos=0;pos<Math.max(1,blob.size);pos+=chunkSize){
   const a=new Uint8Array(await blob.slice(pos,pos+chunkSize).arrayBuffer());let s='';
   for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));
   const data=btoa(s);
   if(pos===0)await Filesystem.writeFile({path,data,directory:Directory.Cache,recursive:true});
   else await Filesystem.appendFile({path,data,directory:Directory.Cache});
  }
  const {uri}=await Filesystem.getUri({path,directory:Directory.Cache});
  await Share.share({title:name,files:[uri],dialogTitle:'Export recording'});
  return;
 }
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function documentBlob(r){
 const {Document,Packer,Paragraph,TextRun,HeadingLevel}=await import('docx');
 const children=[new Paragraph({text:r.title,heading:HeadingLevel.TITLE}),new Paragraph({text:'Recorded '+new Date(r.created).toLocaleString()+' · '+(r.kind==='document'?'Document':fmt(r.samples/16000))})];
 if(r.notes)children.push(new Paragraph({text:'Recording notes',heading:HeadingLevel.HEADING_1}),...r.notes.split('\n').map(text=>new Paragraph({text})));
 children.push(new Paragraph({text:'Transcript',heading:HeadingLevel.HEADING_1}));
 for(const s of r.segments)children.push(new Paragraph({children:[new TextRun({text:'['+sourceRef(s)+'] '+(s.speaker?s.speaker+': ':''),bold:true}),new TextRun(s.text)]}));
 for(const g of r.generated){children.push(new Paragraph({text:g.title,heading:HeadingLevel.HEADING_1}),...g.text.split('\n').map(text=>new Paragraph({text})));}
 return Packer.toBlob(new Document({sections:[{children}]}));
}

export async function pdfBlob(r){
 const {jsPDF}=await import('jspdf');const doc=new jsPDF({unit:'pt',format:'a4'});const width=doc.internal.pageSize.getWidth()-90,height=doc.internal.pageSize.getHeight()-60;let y=50;
 const add=(text,size=10,bold=false)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);for(const line of doc.splitTextToSize(String(text),width)){if(y>height){doc.addPage();y=50;}doc.text(line,45,y);y+=size*1.45;}y+=5;};
 add(r.title,18,true);add('Recorded '+new Date(r.created).toLocaleString()+' | '+fmt(r.samples/16000));if(r.notes)add(r.notes);
 add('Transcript',14,true);for(const s of r.segments)add('['+sourceRef(s)+'] '+(s.speaker?s.speaker+': ':'')+s.text);
 for(const g of r.generated){add(g.title,14,true);add(g.text);}
 return doc.output('blob');
}
