# Local models to download

Everything here is optional. SkyFall (soon Aether) works without any of it, using Claude for the thinking. Download only from the links below, and never put a model's path or a key into a chat or prompt.

| Model | What it is for | Needed? | Where |
| --- | --- | --- | --- |
| Whisper `base` (`ggml-base-q5_1.bin`) | Speech to text on this computer | Already inside the app. Nothing to download. | Bundled, pinned by SHA-256 `422f1ae4…a8898` |
| Whisper `small` (`ggml-small-q5_1.bin`) | Better recognition of accents, Hindi and Hinglish (D22) | Only after `scripts/voice-measure.js` shows it is better for you | https://huggingface.co/ggerganov/whisper.cpp/tree/main |
| Whisper `medium` (`ggml-medium-q5_0.bin`) | Best recognition, slower, bigger | Same as above, if your laptop is fast enough | https://huggingface.co/ggerganov/whisper.cpp/tree/main |
| Qwen3-VL 2B Instruct (`Qwen3VL-2B-Instruct-Q4_K_M.gguf` and `mmproj-Qwen3VL-2B-Instruct-F16.gguf`, about 1.9 GB together, 8 GB memory advised) | A small private model that points at controls on the screen (the local vision helper; it never decides anything) | SkyFall downloads and checks it itself when you choose it in Settings. Manual download is not needed. | https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF (pinned revision `52d6c8ff…d503`) |
| Ollama (alternative way to run Qwen3-VL) | Runs local models as a separate program | Optional alternative | https://ollama.com/download then `ollama pull qwen3-vl:2b-instruct` (https://ollama.com/library/qwen3-vl:2b-instruct); see `docs/local.md` |

## Windows OCR

The text-reading route (S-OCR) uses Windows' own OCR. There is nothing to download. Add the OCR language you need in Windows (Settings, Time & language, Language & region) if a language is missing.

## After downloading a Whisper model

1. In PowerShell: `Get-FileHash <file> -Algorithm SHA256`.
2. Give me the hash and the file name. I pin it in `app/whisper.js` (`small` and `medium` have no hash yet, so they refuse to load, on purpose).
3. Run `scripts/voice-measure.js` (LAPTOP.md row 27) and keep the model only if its numbers beat `base` for your voice.

## Not verified

I did not open these pages from this machine, so check that each link loads and is the publisher you expect. The Qwen files' sizes and hashes are the ones SkyFall already pins in `app/on-device.js`.
