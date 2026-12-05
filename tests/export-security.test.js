import test from 'node:test';
import assert from 'node:assert/strict';
import {exportText} from '../src/core.js';
import {csvCell} from '../src/study.js';
test('HTML export escapes imported source labels',()=>{
 const r={title:'Test',segments:[{start:0,end:1,sourceLabel:'<img src=x onerror=alert(1)>',speaker:'<b>',text:'<script>'}],generated:[]};
 const html=exportText(r,'html');assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<script>'));
});
test('CSV export protects spreadsheet formulas',()=>{
 assert.equal(csvCell('=1+1'), '"\'=1+1"');assert.equal(csvCell('  @SUM(A1)'), '"\'  @SUM(A1)"');assert.equal(csvCell('a"b'),'"a""b"');
});
