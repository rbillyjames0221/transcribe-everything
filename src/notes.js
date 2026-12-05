import {fmt,rankSegments,sourceRef} from './core.js';
const words=s=>String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const stop=new Set('the a an of in to and or is are was were that it this for with on at we they i you our your as by be been have has had ang mga ng na sa ay at ito iyon po ako siya sila natin namin nyo ninyo yung kasi lang din rin'.split(' '));
const quote=s=>'['+(s.recordingTitle?s.recordingTitle+' · ':'')+sourceRef(s)+'] '+(s.speaker?s.speaker+': ':'')+s.text.trim();
const bullet=xs=>xs.length?xs.map(x=>'- '+quote(x)).join('\n'):'- Not explicitly found in the transcript.';
const uniq=xs=>[...new Map(xs.map(x=>[String(x.text).trim().toLowerCase(),x])).values()];
export function importantSegments(segments,limit=16){
 const good=uniq(segments.filter(s=>String(s.text).trim()));
 const freq=new Map();for(const s of good)for(const w of new Set(words(s.text)))if(w.length>2&&!stop.has(w))freq.set(w,(freq.get(w)||0)+1);
 const scores=good.map(s=>({s,score:words(s.text).filter(w=>!stop.has(w)).reduce((n,w)=>n+(freq.get(w)||0),0)/Math.sqrt(Math.max(1,words(s.text).length))}));
 return scores.sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.s).sort((a,b)=>a.start-b.start);
}
export function extractiveNotes(segments,template,question=''){
 const s=segments.filter(x=>typeof x.text==='string'&&x.text.trim());
 if(!s.length)return 'No transcript available.';
 const select=(rx,n=16)=>uniq(s.filter(x=>rx.test(x.text))).slice(0,n);
 const important=importantSegments(s,Math.min(18,Math.max(5,Math.ceil(s.length/4))));
 const base='Extractive notes — direct transcript evidence, not a generative summary.\n';
 if(template==='Question'){const ranked=rankSegments(s,question,12);return base+'\nQuestion: '+question+'\n\nRelevant excerpts\n'+bullet(ranked)+'\n\n'+(ranked.length?'Review these excerpts for the answer.':'No matching source evidence found.');}
 if(template==='Meeting minutes'||template==='Action items'||template==='Developer notes'){
  const decisions=select(/\b(decid(?:e|ed|ing)|agreed|approved|resolved|confirmed|napagkasunduan|desisyon|aprubado)\b/i);
  const tasks=select(/\b(action|task|must|need to|will|assigned|deadline|due|follow up|kailangan|dapat|gagawin|ipasa|tapusin)\b/i);
  const deadlines=select(/\b(deadline|due|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|bukas|lunes|martes|biyernes|oras|petsa)\b/i);
  return base+'\n## Discussion excerpts\n'+bullet(important)+'\n\n## Possible decisions (confirm)\n'+bullet(decisions)+'\n\n## Possible action items (confirm owner and task)\n'+bullet(tasks)+'\n\n## Possible deadlines\n'+bullet(deadlines);
 }
 if(template==='Lecture reviewer'||template==='Legal notes'||template==='Flashcards'||template==='Quiz'){
  const definitions=select(/\b(means|defined|definition|refers to|is called|doctrine|article|section|rule|ibig sabihin|tinatawag|kahulugan|batas)\b/i,20);
  const source=definitions.length?definitions:important;
  const questions=source.slice(0,12).map((x,i)=>(i+1)+'. Explain the concept in this excerpt ['+sourceRef(x)+'].\nAnswer/source: '+x.text).join('\n\n');
  return base+'\n## Key lecture excerpts\n'+bullet(important)+'\n\n## Definitions, rules and authorities mentioned\n'+bullet(definitions)+'\n\n## Review prompts\n'+questions+'\n\nVerify authorities independently; no legal facts were added.';
 }
 return base+'\n## Key source excerpts\n'+bullet(important)+'\n\n## Transcript coverage\n'+s.length+' non-empty segments; '+fmt(s.at(-1).end||s.at(-1).start)+' last timestamp.';
}
