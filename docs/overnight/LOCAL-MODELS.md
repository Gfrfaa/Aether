# Local models to download (owner's line-up, 2026-12-20)

This is the owner's line-up. Links below were found by web search on 2026-12-20 and not opened or checked from this machine; confirm each page is the publisher you expect before downloading. Nothing here is built into the app yet except what is marked. The model names are still candidates until the tests below are run on the laptop.

## Brains in the cloud (no download)

| Brain                           | Role                                                                                                                             | How it connects                                                                                                                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude through Claude Code      | Default. Haiku for short requests, Sonnet for multi-step plans and reading the screen, Opus only after a plan fails twice (D17). | Claude Code on the laptop, signed in with your Claude account. No API key, Aether never touches credentials (D3).                                                                                                                   |
| Codex through your ChatGPT plan | Second brain, only after asking you, when Claude is unavailable or at its limit (D21).                                           | You sign in with ChatGPT in the browser. Aether never collects a Google or ChatGPT password, never reads the browser's or Codex's credential files, and stops and asks you first if the official flow needs Aether to hold a token. |

## Local models (run on the laptop)

| Role                                                                                             | Model                                                                            | Where                                                                                                                                                                                                               | Notes                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eyes (finds buttons and checks that a click worked, only when Windows accessibility info cannot) | **Qwen3-VL 4B Instruct, 4-bit (Q4_K_M)** plus its vision projector (mmproj) file | https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF (official). Alternative quants: https://huggingface.co/bartowski/Qwen_Qwen3-VL-4B-Instruct-GGUF                                                               | Make sure you download the projector file as well, or images will not work. The code today pins the **2B** build (`app/on-device.js`); the 4B build needs its sizes and SHA-256 hashes pinned before Aether may download it.                                  |
| Eyes, if 4B misses too often                                                                     | Qwen3-VL 8B, 4-bit                                                               | Same publisher; search the Qwen3-VL-8B-Instruct-GGUF repo on Hugging Face                                                                                                                                           | More accurate, slower, tight on 8 GB. Link not checked.                                                                                                                                                                                                       |
| Eyes, to compare                                                                                 | **Molmo2 4B** (built for pointing)                                               | https://huggingface.co/allenai/Molmo2-4B (official; its pointing prompt is "Point to the {thing}.")                                                                                                                 | The official weights are not GGUF; community quantised copies exist (for example https://huggingface.co/RedHatAI/Molmo2-4B). Needs a runtime that supports it; check this on the laptop first.                                                                |
| Backup brain (plans only when both cloud brains are unavailable or you choose "local only")      | **Qwen 35B-A3B, standard (not abliterated)**                                     | Search found **Qwen3.5-35B-A3B** GGUF builds, for example https://huggingface.co/unsloth/Qwen3.5-35B-A3B-GGUF and https://huggingface.co/lmstudio-community/Qwen3.5-35B-A3B-GGUF. A "Qwen3.6 35B-A3B" also appears. | I found no model called "Qwen 4 35B-A3B". Check the exact name and version you meant before downloading. These are third-party conversions; avoid the "abliterated" and "heretic" builds, which is what you asked for. Large: spread across GPU, RAM and SSD. |
| Windows OCR (reading text)                                                                       | Windows' own OCR                                                                 | Nothing to download. Add the OCR language in Settings, Time and language, if one is missing.                                                                                                                        | Planned as S-OCR; not built yet.                                                                                                                                                                                                                              |

## The runner

You named **Magnitude** as the program that runs these local models. My search found one LinkedIn post describing "Magnitude" as an inference engine and nothing that confirms a Windows installer, GGUF support or image input, so I cannot give you a verified link. Open its own site or GitHub page and confirm those three things before relying on it. Aether today runs local models through `llama-server` (and Ollama is supported, https://ollama.com/download), so adding Magnitude would be new work and a new dependency, which needs the owner's yes under the Data rules.

## Setup order you gave

1. Install the runner and let it profile the laptop.
2. Download Qwen3-VL 4B first and check the projector file came too.
3. Test: send a screenshot of Settings and ask it to point at one button. Under about half a second, in the right spot, is good.
4. Then try the 35B-A3B and confirm the runner accepts an image for it on your machine.
5. Keep the laptop plugged in and on best performance for these tests.

The eyes and the backup brain take turns on the GPU, since both will not fit in 8 GB at once.

## Whisper (speech to text), unchanged

`base` is bundled. `small` and `medium` are optional, from https://huggingface.co/ggerganov/whisper.cpp/tree/main, and only after `scripts/voice-measure.js` shows they help (LAPTOP row 27). After downloading, run `Get-FileHash <file> -Algorithm SHA256` and give the hash so it can be pinned.

## Not verified

No page was opened from this machine, no file was downloaded, and no accuracy or speed claim is made. The local picks stay candidates until the laptop tests are run.
