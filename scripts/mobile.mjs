import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const p=process.argv[2];if(!['android','ios'].includes(p))throw Error('Specify android or ios');
const npx=process.platform==='win32'?'npx.cmd':'npx';
const run=(...a)=>execFileSync(npx,a,{stdio:'inherit',shell:process.platform==='win32'});
if(!existsSync(p))run('cap','add',p);
if(p==='android'){const file='android/app/src/main/AndroidManifest.xml';let s=readFileSync(file,'utf8');if(!s.includes('android.permission.RECORD_AUDIO'))s=s.replace('</manifest>','<uses-permission android:name="android.permission.RECORD_AUDIO" />\n</manifest>');writeFileSync(file,s);}
else{const file='ios/App/App/Info.plist';let s=readFileSync(file,'utf8');if(!s.includes('NSMicrophoneUsageDescription'))s=s.replace('</dict>','<key>NSMicrophoneUsageDescription</key><string>Record audio locally for transcription.</string>\n</dict>');writeFileSync(file,s);}
run('cap','sync',p);
console.log('Native shell generated. Open using npx cap open '+p+'.');
