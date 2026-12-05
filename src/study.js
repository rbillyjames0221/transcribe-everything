import {fmt,uid,sourceRef} from './core.js';
import {importantSegments} from './notes.js';
const normalize=s=>String(s).normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const stop=new Set('there their these those about which while where would could should because after before through then than that this from with have been being were will into your hindi lahat tungkol kailangan sinabi naman natin kanilang kanilang noong lang yung mga isang para kaya'.split(' '));
export function makeCards(segments,limit=30){
 const source=importantSegments(segments,limit);
 return source.flatMap(s=>{
  const choices=(s.text.match(/[\p{L}\p{N}][\p{L}\p{N}-]{4,}/gu)||[]).filter(x=>!stop.has(x.toLowerCase()));
  if(!choices.length)return [];
  const word=choices.sort((a,b)=>b.length-a.length)[0],i=s.text.indexOf(word);
  const front=s.text.slice(0,i)+'______'+s.text.slice(i+word.length);
  return [{id:uid(),front,answer:word,source:s.text,start:s.start,sourceLabel:s.sourceLabel,due:0,interval:0,reviews:0}];
 });
}
export const correctAnswer=(a,b)=>normalize(a)===normalize(b)&&!!normalize(a);
export function scheduleCard(card,rating,now=Date.now()){
 const intervals={again:0.01,hard:Math.max(1,card.interval*1.2),good:Math.max(2,card.interval*2),easy:Math.max(4,card.interval*3)};
 if(!(rating in intervals))throw Error('Invalid rating');
 const interval=intervals[rating];return {...card,interval,due:now+interval*86400000,reviews:(card.reviews||0)+1,lastRating:rating};
}
export function extractTasks(segments){
 return segments.filter(s=>/\b(action item|task|must|need to|will|assigned|deadline|due|follow up|kailangan|dapat|gagawin|ipasa|tapusin)\b/i.test(s.text)).map(s=>({id:uid(),text:s.text,start:s.start,sourceLabel:s.sourceLabel,owner:'',due:'',status:'review',source:s.text}));
}
export function csvCell(x){let s=String(x??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export function tasksCSV(tasks){return ['Task,Owner,Due,Status,Source timestamp',...tasks.map(t=>[t.text,t.owner,t.due,t.status,sourceRef(t)].map(csvCell).join(','))].join('\r\n');}
function ics(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c);}
export function tasksICS(tasks,now=new Date()){
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Transcribe Everything//Tasks//EN','CALSCALE:GREGORIAN',...tasks.filter(t=>/^\d{4}-\d{2}-\d{2}$/.test(t.due)&&t.status!=='done').flatMap(t=>['BEGIN:VTODO','UID:'+ics(t.id)+'@transcribe-everything','DTSTAMP:'+stamp,'DUE;VALUE=DATE:'+t.due.replaceAll('-',''),'SUMMARY:'+ics(t.text),'DESCRIPTION:'+ics('Owner: '+(t.owner||'Not assigned')+' | source '+sourceRef(t)),'STATUS:NEEDS-ACTION','END:VTODO']),'END:VCALENDAR',''].join('\r\n');
}
export function speakerStats(segments){
 const m=new Map();for(const s of segments){const k=s.speaker||'Unlabeled';const x=m.get(k)||{speaker:k,seconds:0,words:0,segments:0};x.seconds+=Math.max(0,s.end-s.start);x.words+=(s.text.match(/[\p{L}\p{N}]+/gu)||[]).length;x.segments++;m.set(k,x);}
 return [...m.values()].sort((a,b)=>b.seconds-a.seconds);
}
