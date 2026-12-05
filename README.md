# Transcribe Everything

Offline-first recording, transcription and AI study/meeting workspace. No account, transcription API, or audio uploads. Documents are parsed locally; imported document text is stored, not the original file. Scanned PDFs require OCR outside the app. The web application is installable as a PWA; Capacitor packages the same code for Android and iOS.

## Run

Node 22+ is required.

    npm install --ignore-scripts
    npm test
    npm run dev

Open the localhost address for microphone access. Production:

    npm run build
    npm run preview

Serve dist over HTTPS. Install a model explicitly in AI models, then use it offline. The initial model download requires internet. Use English, Filipino or automatic Taglish mode. Larger models can fail on low-memory devices. The app deliberately uses a shared single-thread WASM inference backend for compatibility.

## Mobile

    npm run mobile:android
    npx cap open android

Requires Android SDK and JDK 21. For iOS on macOS:

    npm run mobile:ios
    npx cap open ios

Requires Xcode and CocoaPods; sign with your own Apple developer account for device distribution. GitHub Actions includes web and unsigned debug/simulator builds. Native shells include native PCM capture (Android foreground microphone service and iOS AVAudioEngine), but real-device background and interruption behavior is not yet verified.

## What is implemented

- Microphone capture to 16 kHz mono PCM or optional compact IMA ADPCM storage, persisted in one-second IndexedDB transactions; pause/resume, bookmark, recording timer and level meter, local playback, interrupted recording recovery.
- Audio/video import where supported by the platform decoder; multiple files; WAV export, timestamped TXT, Markdown, Word DOCX, JSON, SRT, VTT. Mobile exports use a native share sheet.
- Multilingual local Whisper models (Tiny, Base, Small; optional experimental Medium and Large), model download/cache verification and offline model archive transfer, explicit offline inference, bounded ASR windows and resumable transcript checkpoints. Optional live partial transcription and automatic post-recording transcription and note generation.
- Local diarization using diarization-js (pyannote + WeSpeaker) in bounded five-minute windows with overlap-based label stitching; speaker renaming and transcript editing.
- Lightweight SmolLM2 and optional Qwen assistant with lecture reviewers, meeting minutes, summaries, quizzes, flashcards, translation, custom templates, source timestamp prompts and lexical retrieval across the library.
- Local library search, PDF/DOCX/TXT/Markdown/CSV text ingestion with source-page references, favorites, folders, tags, notes, generated note editing, backup/restore, settings, storage persistence and offline PWA shell.
- Android/iOS build scripts, Vercel config, CI and core tests.

## Known limits / release gates

This is an implementation, not a certified production release. There is no independent accuracy benchmark for Filipino/Taglish, no dedicated fine-tuned Taglish pack, and native screen-lock/background recording is implemented but not yet device-verified. Browser storage may be evicted. PCM WAV import is streamed in bounded chunks; other codecs still depend on browser decode memory. WAV containers are limited to 4 GB. Diarization uses bounded windows; distant speakers without overlapping speech may receive new labels. Persistent biometric speaker identification is not implemented. Generative outputs can be wrong, and long recordings produce section-by-section notes rather than a guaranteed exhaustive global summary. WebView offline models, native recording and mic permissions need physical device testing. Encrypted password-protected backups, optional multilingual E5 search, interactive flashcards, task boards, a foreground job queue, non-destructive audio editing and local-system-voice read-aloud are implemented. Optional Silero VAD, experimental WebGPU initialization with WASM fallback, word timings, custom vocabulary and compact audio storage are implemented. Full active-database encryption, native TTS model packs, dedicated Taglish fine-tuning and native C++ inference acceleration remain release work.

See docs/RELEASE_CHECKLIST.md for outstanding release criteria. Model redistribution rights must be reviewed separately; the app downloads from original model sources rather than mirroring weights.

## Privacy

Audio and transcripts remain local. The app uses network access only for its own assets and explicit AI pack installation. Record with informed consent and follow local recording laws. Plain backups contain unencrypted recordings and transcripts; use encrypted backup for sensitive files. The active database is not an encrypted vault.
