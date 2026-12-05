export const RATE=16000;
export const PACKS=[
 {id:'tiny',name:'Whisper Tiny',model:'Xenova/whisper-tiny',kind:'asr',detail:'Fast · multilingual · approximately 45 MB'},
 {id:'base',name:'Whisper Base',model:'Xenova/whisper-base',kind:'asr',detail:'Balanced · multilingual · approximately 80 MB'},
 {id:'small',name:'Whisper Small',model:'Xenova/whisper-small',kind:'asr',detail:'Higher capacity · multilingual · approximately 250 MB'},
 {id:'speakers',name:'Speaker detection',kind:'speaker',detail:'Pyannote + WeSpeaker · approximately 34 MB'},
 {id:'assistant',name:'Local AI assistant',model:'onnx-community/SmolLM2-135M-Instruct-ONNX-MHA',kind:'llm',detail:'Lightweight SmolLM2 · ~137 MB weights · English-oriented',sha256:'d5754584650dbbadc2b9d340e2881c51fb0f38c485b0387c04cbf5935a2d4041'},
 {id:'assistant-qwen',name:'Multilingual AI assistant',model:'onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA',kind:'llm',detail:'Qwen 0.5B · advanced, experimental · higher memory'},
 {id:'embeddings',name:'Semantic search',model:'Xenova/multilingual-e5-small',kind:'embedding',detail:'Multilingual E5 · ~118 MB weights',sha256:'f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193'},
 {id:'vad',name:'Speech detection',model:'onnx-community/silero-vad',kind:'vad',detail:'Silero voice activity detection · ~2.24 MB · optional'},
 {id:'medium',name:'Whisper Medium',model:'Xenova/whisper-medium',kind:'asr',detail:'Advanced · high memory · experimental'},
 {id:'turbo',name:'Whisper Large V3 Turbo',model:'onnx-community/whisper-large-v3-turbo',kind:'asr',detail:'Advanced · high memory · experimental'},
 {id:'large',name:'Whisper Large V3',model:'Xenova/whisper-large-v3',kind:'asr',detail:'Maximum capacity · desktop-class memory · experimental'}
];
export const LANGS=[['auto','Auto detect'],['en','English'],['tl','Filipino / Tagalog'],['taglish','Taglish (automatic multilingual)'],['ja','Japanese'],['ko','Korean'],['zh','Chinese'],['es','Spanish'],['fr','French'],['de','German'],['id','Indonesian'],['vi','Vietnamese'],['ar','Arabic'],['hi','Hindi'],['th','Thai'],['pt','Portuguese'],['ru','Russian']];
export const TEMPLATES={
 'Lecture reviewer':'Make a compact but complete study reviewer with topics, definitions, key concepts, explanations, examples and questions. For legal material separate cited authorities from claims and do not invent laws or cases.',
 'Meeting minutes':'Create meeting minutes: topics, decisions, action items, owners and deadlines. Mark missing information as not stated.',
 'Summary':'Write a faithful summary and key points.',
 'Flashcards':'Create question and answer flashcards from the source.',
 'Quiz':'Create practice questions and a separate answer key.',
 'Interview':'Extract questions, answers and significant quotations.',
 'Legal notes':'Extract issues, arguments, legal authorities expressly mentioned and unresolved questions. Do not invent or independently validate citations.',
 'Developer notes':'Extract requirements, technical decisions, tasks, risks and open questions.',
 'Podcast notes':'Create show notes, chapters and key quotations.',
 'Action items':'List tasks, assignees and due dates only when supported.',
 'English translation':'Translate faithfully to English. Preserve names and uncertainty.',
 'Filipino translation':'Translate faithfully to Filipino. Preserve names and uncertainty.'
};
export const fmt=(s=0)=>{s=Math.max(0,Math.floor(s||0));return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(x=>String(x).padStart(2,'0')).join(':')};
export function uid(){if(globalThis.crypto.randomUUID)return globalThis.crypto.randomUUID();const b=globalThis.crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const s=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-');}
export function sourceRef(s){return typeof s.sourceLabel==='string'&&s.sourceLabel?s.sourceLabel:fmt(s.start);}
export const escapeHtml=(s='')=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function newRecording(title,language='auto',model='tiny'){
 return {id:uid(),title,language,model,created:Date.now(),updated:Date.now(),samples:0,nextSeq:0,status:'recording',segments:[],generated:[],notes:'',folder:'',tags:'',bookmarks:[],favorite:false,checkpoint:0};
}
export function wavHeader(samples,rate=RATE){
 if(!Number.isSafeInteger(samples)||samples<0||samples*2>0xffffffff-36)throw new Error('WAV exceeds the 4 GB container limit. Export shorter sections.');
 const b=new ArrayBuffer(44),v=new DataView(b),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+samples*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,samples*2,true);return b;
}
export function pcm16(float){return Int16Array.from(float,v=>Math.round(Math.max(-1,Math.min(1,v))*(v<0?32768:32767)))}
export function fromPCM(pcm){return Float32Array.from(pcm,v=>v/32768)}
export function mergeSegments(old,raw,offset,limit,minMid=0,maxMid=Infinity){
 const next=[...old];
 for(const c of raw||[]){
  const text=String(c.text||'').trim();if(!text)continue;
  const start=Math.max(offset,Math.min(limit,offset+(c.timestamp?.[0]??0)));
  const end=Math.max(start,Math.min(limit,offset+(c.timestamp?.[1]??limit-offset)));
  const mid=(start+end)/2;if(mid<minMid||mid>=maxMid||end<=start)continue;
  if(next.some(s=>s.text===text&&Math.abs(s.start-start)<2))continue;
  next.push({start,end,text,speaker:'',id:uid(),...(c.words?{words:c.words.map(w=>({text:w.text,start:Math.max(start,offset+w.start),end:Math.min(end,offset+w.end)})).filter(w=>w.end>w.start)}:{})});
 }
 return next.sort((a,b)=>a.start-b.start);
}
export function labelSpeakers(segments,turns){
 return segments.map(s=>{
  let best=0,label='';
  for(const t of turns){const overlap=Math.max(0,Math.min(s.end,t.end)-Math.max(s.start,t.start));if(overlap>best){best=overlap;label='Speaker '+(Number.isFinite(t.speaker)?t.speaker+1:String(t.speaker??t.label??t.id??'unknown'));}}
  return {...s,speaker:label||'Unknown speaker'};
 });
}
const timecode=(s,sep)=>fmt(s)+sep+String(Math.floor((Math.max(0,s)%1)*1000)).padStart(3,'0');
export function exportText(r,format='txt'){
 const seg=r.segments||[], line=s=> (s.speaker?s.speaker+': ':'')+s.text;
 if(format==='json')return JSON.stringify(r,null,2);
 const esc=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 if(format==='html')return '<!doctype html><meta charset="utf-8"><title>'+esc(r.title)+'</title><h1>'+esc(r.title)+'</h1>'+seg.map(s=>'<p><b>'+esc(sourceRef(s))+' '+esc(s.speaker)+'</b> '+esc(s.text)+'</p>').join('')+(r.generated||[]).map(g=>'<h2>'+esc(g.title)+'</h2><pre>'+esc(g.text)+'</pre>').join('');
 if(format==='csv'){const cell=x=>{let s=String(x??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return ['Start,End,Speaker,Text',...seg.map(s=>[sourceRef(s),s.sourceLabel?'':fmt(s.end),s.speaker,s.text].map(cell).join(','))].join('\r\n');}
 if(format==='ass'){const tc=s=>fmt(s).replace(/^0/,'')+'.'+String(Math.floor((s%1)*100)).padStart(2,'0');return '[Script Info]\nScriptType: v4.00+\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,30,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,20,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'+seg.map(s=>'Dialogue: 0,'+tc(s.start)+','+tc(s.end)+',Default,,0,0,0,,'+line(s).replace(/[{}]/g,'').replace(/\\/g,'/').replace(/\r?\n/g,'\\N')).join('\n');}

 if(format==='srt'||format==='vtt')return (format==='vtt'?'WEBVTT\n\n':'')+seg.map((s,i)=>(format==='srt'?(i+1)+'\n':'')+timecode(s.start,format==='srt'?',':'.')+' --> '+timecode(s.end,format==='srt'?',':'.')+'\n'+line(s).replace(/-->/g,'→')+'\n').join('\n');
 if(format==='md')return '# '+r.title+'\n\n'+seg.map(s=>'**'+sourceRef(s)+'** '+line(s)).join('\n\n')+'\n\n'+(r.generated||[]).map(x=>'## '+x.title+'\n\n'+x.text).join('\n\n');
 return seg.map(s=>'['+sourceRef(s)+'] '+line(s)).join('\n');
}
export function rankSegments(segments,query,limit=24){
 const words=[...new Set(String(query).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])].filter(w=>w.length>2);
 return segments.map(s=>({s,score:words.reduce((n,w)=>n+(s.text.toLowerCase().includes(w)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.s).sort((a,b)=>a.start-b.start);
}
export function splitText(text,max=5000){
 const out=[];let p=0;while(p<text.length){let e=Math.min(text.length,p+max);if(e<text.length){const br=text.lastIndexOf('\n',e);if(br>p+max/2)e=br+1;}out.push(text.slice(p,e));p=e;}return out;
}

// Stitch overlapping diarization windows without assuming that local speaker IDs are global.
export function stitchSpeakerTurns(previous,turns,offset,end,overlap=20){
 const local=turns.map(t=>({start:Math.max(offset,offset+Number(t.start)),end:Math.min(end,offset+Number(t.end)),local:String(t.speaker??t.id??'unknown')})).filter(t=>Number.isFinite(t.start)&&Number.isFinite(t.end)&&t.end>t.start);
 const scores=new Map(),mapping=new Map(),used=new Set();
 const cutoff=offset+(previous.length?overlap/2:0);
 for(const t of local)for(const p of previous){if(p.end<=offset||p.start>=offset+overlap)continue;const seconds=Math.max(0,Math.min(t.end,p.end)-Math.max(t.start,p.start));if(seconds>0){const key=JSON.stringify([t.local,p.speaker]);scores.set(key,(scores.get(key)||0)+seconds);}}
 for(const [key,v] of [...scores].sort((a,b)=>b[1]-a[1])){const [id,speaker]=JSON.parse(key);if(v>=0.25&&!mapping.has(id)&&!used.has(speaker)){mapping.set(id,speaker);used.add(speaker);}}
 let next=previous.reduce((n,t)=>Math.max(n,t.speaker+1),0);
 for(const t of local)if(!mapping.has(t.local))mapping.set(t.local,next++);
 const retained=previous.filter(t=>t.start<cutoff).map(t=>({...t,end:Math.min(t.end,cutoff)})).filter(t=>t.end>t.start);
 return [...retained,...local.map(t=>({start:Math.max(t.start,cutoff),end:t.end,speaker:mapping.get(t.local)})).filter(t=>t.end>t.start)].sort((a,b)=>a.start-b.start);
}

export function groupWordChunks(chunks){
 const groups=[];let current=null;
 for(const c of chunks||[]){
  const text=String(c.text||''),start=c.timestamp?.[0],end=c.timestamp?.[1];if(!text.trim()||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)continue;
  if(!current||start-current.timestamp[1]>0.8||current.text.length>150||/[.!?。！？]$/.test(current.text.trim())||end-current.timestamp[0]>8){current={text:'',timestamp:[start,end],words:[]};groups.push(current);}
  current.text+=text;current.timestamp[1]=end;current.words.push({text:text.trim(),start,end});
 }
 return groups;
}
