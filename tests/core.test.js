import test from 'node:test';
import assert from 'node:assert/strict';
import {fmt,wavHeader,pcm16,mergeSegments,exportText,rankSegments,splitText,labelSpeakers,stitchSpeakerTurns} from '../src/core.js';
test('duration and PCM header',()=>{assert.equal(fmt(3661),'01:01:01');const v=new DataView(wavHeader(16000));assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint32(40,true),32000);assert.throws(()=>wavHeader(2**31));});
test('PCM clipping',()=>assert.deepEqual([...pcm16([-2,0,2])],[-32768,0,32767]));
test('timestamp ownership and duplicate avoidance',()=>{let r=mergeSegments([],[{text:'Hi',timestamp:[1,2]},{text:'Other',timestamp:[8,9]}],10,30,10,17);assert.equal(r.length,1);r=mergeSegments(r,[{text:'Hi',timestamp:[0,1]}],11,30);assert.equal(r.length,1);});
test('speaker overlap and export',()=>{const seg=labelSpeakers([{start:1,end:4,text:'Hello'}],[{start:0,end:5,speaker:0}]);assert.equal(seg[0].speaker,'Speaker 1');assert.match(exportText({segments:seg},'srt'),/00:00:01,000 --> 00:00:04,000/);assert.match(exportText({segments:seg},'vtt'),/^WEBVTT/);});
test('retrieval and partition retain source',()=>{assert.equal(rankSegments([{start:0,text:'hello world'},{start:1,text:'deadline Friday'}],'deadline')[0].start,1);const s='a'.repeat(10001);assert.equal(splitText(s).join(''),s);});
test('diarization window IDs match by overlap, not local ID',()=>{const a=stitchSpeakerTurns([],[{start:0,end:100,speaker:'a'},{start:100,end:300,speaker:'b'}],0,300);const b=stitchSpeakerTurns(a,[{start:0,end:40,speaker:'different-id'},{start:40,end:60,speaker:'c'}],280,340);assert.equal(b.find(x=>x.start===290).speaker,1);assert.equal(b.at(-1).speaker,2);assert.equal(b[1].end,290);});
