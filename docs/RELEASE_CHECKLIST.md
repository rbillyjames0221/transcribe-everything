# Release verification

No feature is considered production-verified until the relevant test is completed.

| Gate | Test |
|---|---|
| Web build | npm install --ignore-scripts, npm test, npm run build |
| PWA | HTTPS, service worker active, airplane-mode reload, model load from cache |
| Recording | permission denial, pause/resume, hour-long capture, interrupted capture recovery, low storage |
| Transcription | genuine speech, English, Filipino, Taglish, silence, model cancellation, partial resume |
| Speaker | 2–10 speakers, overlap, manual renaming, compare against manually labeled speech |
| AI notes | install Qwen, airplane-mode summaries, reviewer and minutes, verify factual claims and timestamps |
| Library | export formats, edit and search, backup restore byte-for-byte |
| Android | CI assembleDebug, install and test microphone and offline packs on real device |
| iOS | simulator build, then sign and test on a physical device |
| Security | audit model-source licenses, dependency audit, network capture confirming no audio upload |
| Long-term | 8-hour recording, memory/temperature profiling, lock-screen/background recording native service |
| Additional research scope | native background recording device verification, persistent speaker profiles, encrypted vault, semantic search, TTS, direct native PDF generator, broader codecs, specialized Filipino models, optional sync |

## Model references
- https://huggingface.co/Xenova/whisper-tiny
- https://huggingface.co/Xenova/whisper-base
- https://huggingface.co/Xenova/whisper-small
- https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct
- https://huggingface.co/briox/diarization-js-community-1
- https://github.com/adamwulf/speech-diarization (API reference)
- https://huggingface.co/docs/transformers.js/

Verify model weights and all upstream licenses before mirroring or commercial redistribution. Model cache verification does not yet include an application-level cryptographic manifest.

The extended inference CI job tests actual downloaded speaker and assistant models with the network disabled. Passing this smoke test is not a multi-speaker accuracy or summary-quality benchmark.
