# Native microphone capture

Android uses AudioRecord in a microphone foreground service with ongoing notification and stop action. iOS uses AVAudioEngine with an audio background mode and permission prompt. Both write atomic one-second mono 16 kHz PCM chunks to private native storage independently of the WebView. The JS bridge imports each sequence to IndexedDB and acknowledges only after the transaction commits. Recovery imports unacknowledged chunks after restart. Background AI inference is not guaranteed. Audio route interruptions can still terminate recording; real-device lock-screen, call, force-close, thermal and long-duration tests are required before production release.

Web uses AudioWorklet and the same IndexedDB schema. Browser lock-screen recording cannot be promised.
