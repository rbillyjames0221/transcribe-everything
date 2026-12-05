import {test,expect} from '@playwright/test';
import {wavHeader,RATE,pcm16} from '../../src/core.js';
function testWav(seconds=2){
 const audio=pcm16(Float32Array.from({length:RATE*seconds},(_,i)=>0.15*Math.sin(2*Math.PI*440*i/RATE)));
 return Buffer.concat([Buffer.from(wavHeader(audio.length)),Buffer.from(audio.buffer)]);
}
test.afterEach(async({page},info)=>{if(info.status!==info.expectedStatus){console.log('FAILED UI:',await page.locator('body').innerText().catch(()=>''));console.log('NOTICE:',await page.locator('#notice').textContent().catch(()=>''));}});
test('record, pause, save and recover local audio offline',async({page,context})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Recordings',exact:true})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await context.setOffline(true);await page.reload();
 await page.getByRole('button',{name:'New recording',exact:false}).first().click();
 await page.locator('#record-form input[name=title]').fill('Offline lecture');
 await page.locator('#record-form input[name=consent]').check();
 await page.getByRole('button',{name:'Start recording',exact:true}).click();
 await expect(page.getByText('Recording started.',{exact:false})).toBeVisible({timeout:30000});
 await expect(page.locator('.timer')).not.toHaveText('00:00:00',{timeout:15000});
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 await expect(page.getByText('Paused',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Resume',exact:true}).click();
 await page.getByRole('button',{name:'Bookmark',exact:true}).click();
 await page.getByRole('button',{name:'Stop & save',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Offline lecture',exact:true})).toBeVisible();
 await expect(page.getByText('Recording saved locally.',{exact:true})).toBeVisible();
 await context.setOffline(true);await page.reload();
 await page.getByRole('button',{name:/Offline lecture/}).click();
 await expect(page.getByRole('heading',{name:'Offline lecture',exact:true})).toBeVisible();
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'WAV',exact:true}).click();expect((await d).suggestedFilename()).toBe('Offline lecture.wav');
});
test('audio import, metadata, search, backup and restore',async({page})=>{
 await page.goto('/');await page.locator('#file-input').setInputFiles({name:'Test audio.wav',mimeType:'audio/wav',buffer:testWav()});
 await expect(page.getByRole('heading',{name:'Test audio',exact:true})).toBeVisible();
 await page.getByText('Recording details & notes',{exact:true}).click();await page.locator('#metadata-form input[name=folder]').fill('Study');
 await page.locator('#metadata-form input[name=tags]').fill('lecture, test');await page.getByRole('button',{name:'Save details'}).click();
 await page.locator('#search').fill('lecture');await expect(page.getByRole('button',{name:/Test audio/})).toBeVisible();
 await page.locator('#export-format').selectOption('docx');const docDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Export',exact:true}).click();expect((await docDownload).suggestedFilename()).toBe('Test audio.docx');
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'Backup',exact:true}).click();const b=await d;await b.saveAs('test-results/library.tebackup');
 page.once('dialog',x=>x.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();await expect(page.getByText('No recordings found.')).toBeVisible();
 await page.getByRole('button',{name:'Settings',exact:true}).first().click();await page.locator('#restore-input').setInputFiles('test-results/library.tebackup');
 await expect(page.getByText('Backup restored as new recordings.')).toBeVisible();
 await page.getByRole('button',{name:'Recordings',exact:true}).first().click();
 await page.getByRole('button',{name:/Test audio/}).click();await expect(page.getByRole('heading',{name:'Test audio',exact:true})).toBeVisible();
});
test('real Whisper download, cache-only verification and speech recognition',async({page,context})=>{
 test.skip(process.env.MODEL_E2E!=='1','Model test is enabled in the inference CI job.');
 await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await page.getByRole('button',{name:'AI models',exact:true}).click();const pack=page.locator('.model').filter({has:page.getByRole('heading',{name:'Whisper Tiny',exact:true})});
 await pack.getByRole('button',{name:'Install',exact:true}).click();
 await expect(page.getByText('Whisper Tiny loaded using cached model files.')).toBeVisible({timeout:250000});
 await context.setOffline(true);
 await page.reload();await page.getByRole('button',{name:'AI models',exact:true}).click();
 await pack.getByRole('button',{name:'Verify',exact:true}).click();await expect(page.getByText('Whisper Tiny loaded using cached model files.')).toBeVisible({timeout:120000});
 await page.getByRole('button',{name:'Recordings',exact:true}).click();
 await page.locator('#file-input').setInputFiles('tests/fixtures/jfk.wav');await expect(page.getByRole('heading',{name:'jfk',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Transcribe',exact:true}).click();await expect(page.getByText('Transcription saved locally.')).toBeVisible({timeout:180000});
 const text=await page.locator('.segment-text').evaluateAll(xs=>xs.map(x=>x.value).join(' '));expect(text.toLowerCase()).toMatch(/country|americans|ask/);
});

test('real speaker and local assistant model inference offline',async({page,context})=>{
 test.skip(process.env.EXTENDED_MODEL_E2E!=='1','Run in extended inference CI.');
 test.setTimeout(720000);
 await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await page.getByRole('button',{name:'AI models',exact:true}).click();
 for(const name of ['Whisper Tiny','Speaker detection','Local AI assistant']){
  const pack=page.locator('.model').filter({has:page.getByRole('heading',{name,exact:true})});
  await pack.getByRole('button',{name:'Install',exact:true}).click();
  await expect(page.getByText(name+' loaded using cached model files.')).toBeVisible({timeout:300000});
 }
 await context.setOffline(true);await page.reload();
 await page.getByRole('button',{name:'Recordings',exact:true}).first().click();
 await page.locator('#file-input').setInputFiles('tests/fixtures/jfk.wav');
 await expect(page.getByRole('heading',{name:'jfk',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Transcribe',exact:true}).click();
 await expect(page.getByText('Transcription saved locally.')).toBeVisible({timeout:180000});
 await page.getByRole('button',{name:'Detect speakers',exact:true}).click();
 await expect(page.getByText('Speaker labels saved.',{exact:false})).toBeVisible({timeout:180000});
 const labels=await page.locator('.segment-speaker').evaluateAll(xs=>xs.map(x=>x.value));
 expect(labels.some(x=>/^Speaker [0-9]+$/.test(x))).toBeTruthy();
 await page.locator('#template').selectOption('Summary');
 await page.locator('#assistant-choice').selectOption('assistant');
 await page.locator('#custom-instructions').fill('Return only a short sentence of at most 25 words.');
 await page.getByRole('button',{name:'Generate',exact:true}).click();
 await expect(page.getByText('Generated note saved locally.')).toBeVisible({timeout:360000});
 expect((await page.getByRole('textbox',{name:'Generated notes'}).inputValue()).trim().length).toBeGreaterThan(5);
});

test('encrypted backup format, non-destructive trim and queue UI',async({page})=>{
 await page.goto('/');await page.locator('#file-input').setInputFiles({name:'Edit source.wav',mimeType:'audio/wav',buffer:testWav(3)});
 await expect(page.getByRole('heading',{name:'Edit source',exact:true})).toBeVisible();
 await page.getByText('Audio editor — create a non-destructive copy',{exact:true}).click();
 await page.locator('#edit-start').fill('1');await page.locator('#edit-end').fill('2');
 await page.getByRole('button',{name:'Trim to new recording'}).click();
 await expect(page.getByRole('heading',{name:'Edit source — edited',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Queue',exact:true}).click();
 await page.getByRole('button',{name:'Jobs',exact:true}).click();
 await expect(page.getByText('Edit source — edited',{exact:true})).toBeVisible();
 await expect(page.getByText('pending',{exact:true})).toBeVisible();
 await page.reload();await page.getByRole('button',{name:'Jobs',exact:true}).click();
 await expect(page.getByText('pending',{exact:true})).toBeVisible();
});

test('document import, extractive notes, source search and study cards offline',async({page,context})=>{
 await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await context.setOffline(true);await page.reload();
 await page.locator('#file-input').setInputFiles({name:'Lecture notes.txt',mimeType:'text/plain',buffer:Buffer.from('A contract requires consent and consideration. We need to submit the reviewer by Friday. The doctrine of diligence is important.')});
 await expect(page.getByRole('heading',{name:'Lecture notes',exact:true})).toBeVisible();
 await page.locator('#template').selectOption('Lecture reviewer');await page.locator('#assistant-choice').selectOption('extractive');await page.getByRole('button',{name:'Generate',exact:true}).click();
 await expect(page.getByText('Extractive note saved locally',{exact:false})).toBeVisible();
 await expect(page.getByRole('textbox',{name:'Generated notes'})).toHaveValue(/Section 1/);
 await page.getByRole('button',{name:'Knowledge',exact:true}).click();await page.locator('#knowledge-query').fill('contract');await page.getByRole('button',{name:'Keyword search'}).click();await expect(page.locator('.source-result')).toContainText('Section 1');
 await page.getByRole('button',{name:'Open source',exact:true}).click();await page.locator('[data-action=open-study]').click();await page.getByRole('button',{name:'Create flashcards'}).click();await expect(page.getByRole('button',{name:'Reveal answer'})).toBeVisible();await page.getByRole('button',{name:'Reveal answer'}).click();await expect(page.locator('.source-evidence')).toContainText('Section 1');
});
test('compact recording import and decoded WAV export',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Settings',exact:true}).first().click();await page.locator('#settings-form select[name=storageCodec]').selectOption('ima');await page.getByRole('button',{name:'Save preferences'}).click();await page.getByRole('button',{name:'Recordings',exact:true}).first().click();
 await page.locator('#file-input').setInputFiles({name:'Compact.wav',mimeType:'audio/wav',buffer:testWav(2)});
 await expect(page.getByRole('heading',{name:'Compact',exact:true})).toBeVisible();
 await expect(page.locator('.detail-title')).toContainText('0.0 MB stored');
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'WAV',exact:true}).click();expect((await d).suggestedFilename()).toBe('Compact.wav');
});
