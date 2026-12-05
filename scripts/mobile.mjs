import {existsSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const p=process.argv[2];if(!['android','ios'].includes(p))throw Error('Specify android or ios');
const npx=process.platform==='win32'?'npx.cmd':'npx';
const run=(...a)=>execFileSync(npx,a,{stdio:'inherit',shell:process.platform==='win32'});
if(!existsSync(p))run('cap','add',p);
if(p==='android'){
 const file='android/app/src/main/AndroidManifest.xml';let s=readFileSync(file,'utf8');
 for(const permission of ['RECORD_AUDIO','FOREGROUND_SERVICE','FOREGROUND_SERVICE_MICROPHONE','WAKE_LOCK'])if(!s.includes('android.permission.'+permission+'"'))s=s.replace('</manifest>','<uses-permission android:name="android.permission.'+permission+'" />\n</manifest>');
 if(!s.includes('TERecorderService'))s=s.replace('</application>','<service android:name=".TERecorderService" android:foregroundServiceType="microphone" android:exported="false" />\n</application>');
 writeFileSync(file,s);
 const dir='android/app/src/main/java/com/transcribeeverything/app/';
 for(const f of ['TERecorderService.java','TERecorderPlugin.java'])copyFileSync('native/android/'+f,dir+f);
 const activity=dir+'MainActivity.java';let a=readFileSync(activity,'utf8');
 if(!a.includes('TERecorderPlugin.class'))a=a.replace(/public class MainActivity extends BridgeActivity\s*\{[\s\S]*?\}/,'public class MainActivity extends BridgeActivity {\n  @Override public void onCreate(android.os.Bundle savedInstanceState){\n    registerPlugin(TERecorderPlugin.class);\n    super.onCreate(savedInstanceState);\n  }\n}');
 writeFileSync(activity,a);
}else{
 const file='ios/App/App/Info.plist';let s=readFileSync(file,'utf8');
 if(!s.includes('NSMicrophoneUsageDescription'))s=s.replace('</dict>','<key>NSMicrophoneUsageDescription</key><string>Record audio locally for transcription.</string>\n</dict>');
 if(!s.includes('UIBackgroundModes'))s=s.replace('</dict>','<key>UIBackgroundModes</key><array><string>audio</string></array>\n</dict>');
 writeFileSync(file,s);
 const storyboard='ios/App/App/Base.lproj/Main.storyboard';let story=readFileSync(storyboard,'utf8');
 story=story.replace('customClass="CAPBridgeViewController" customModule="Capacitor"','customClass="TEBridgeViewController" customModule="App" customModuleProvider="target"');writeFileSync(storyboard,story);
 const delegate='ios/App/App/AppDelegate.swift';let swift=readFileSync(delegate,'utf8').split('// Appended to the generated AppDelegate.swift')[0];
 swift+='\n'+readFileSync('native/ios/TERecorder.swift','utf8');writeFileSync(delegate,swift);
}
run('cap','sync',p);
console.log('Native shell and PCM recorder generated. Open using npx cap open '+p+'.');
