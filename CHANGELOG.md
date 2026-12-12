## [0.8.1](https://github.com/d0nj/9router/compare/v0.8.0...v0.8.1) (2026-12-12)

### Bug Fixes

* **chatgpt:** rotate accounts on subscription sharing usage limit ([d64297d](https://github.com/d0nj/9router/commit/d64297d3d5ebf4405055af87dfcaa0938b2b6dbe))

# [0.8.0](https://github.com/d0nj/9router/compare/v0.7.0...v0.8.0) (2026-12-12)

### Features

* **chatgpt:** add ChatGPT token-sharing provider alongside legacy Codex ([a37d707](https://github.com/d0nj/9router/commit/a37d7078143e38150d2238d7397681afe17a8712))

# [0.7.0](https://github.com/d0nj/9router/compare/v0.6.0...v0.7.0) (2026-12-12)

### Features

* **codex:** align legacy fingerprint with desktop core and remove token-sharing login ([a20e108](https://github.com/d0nj/9router/commit/a20e10812316c478efd1f353ee705241df759538))
* **codex:** replace legacy OAuth with ChatGPT token-sharing sign-in ([629674b](https://github.com/d0nj/9router/commit/629674be671e84e6a538b8f2260f5dde1dfbf77b))
* **codex:** restore legacy login for backend-api inference, usage and reset credits ([8275b80](https://github.com/d0nj/9router/commit/8275b801d62c4690206054eabdbb7eb8675d2dd6))

# [0.6.0](https://github.com/d0nj/9router/compare/v0.5.129...v0.6.0) (2026-12-11)

### Bug Fixes

* **antigravity:** mirror native request identity and bound 429 re-sends ([2ed59a1](https://github.com/d0nj/9router/commit/2ed59a160f62646f96af0c31442fcb15d9a91ded))
* **antigravity:** preserve inline text attachments ([90e7293](https://github.com/d0nj/9router/commit/90e729315239f2a44985e2c9e93a26b7dd9214cb))
* **antigravity:** restore persisted Gemini tool signatures ([0e6fb26](https://github.com/d0nj/9router/commit/0e6fb267cb93679ae95c7550920bdf2d94e575bd))
* **antigravity:** strip agent fingerprints and drop empty system parts ([46acf3c](https://github.com/d0nj/9router/commit/46acf3c6ffc4566bee13a9492989ebb21faed888))
* **auth:** release 429 locks once usage shows quota is back ([d70dace](https://github.com/d0nj/9router/commit/d70dace44f86d7bb7d0c8712ab706c1a58afe8ba))
* **azure:** route requests to configured deployment pools ([0641ab7](https://github.com/d0nj/9router/commit/0641ab7571f53ae42d09e7ccacf08e712eab851a))
* **capabilities:** add GLM-5.4 (1M context, thinking cannot be disabled) ([25ec5b6](https://github.com/d0nj/9router/commit/25ec5b689acd37c26ff9e599dbdd087de4b96a27))
* **capabilities:** advertise the real Command Code output cap ([53e2553](https://github.com/d0nj/9router/commit/53e2553bfb6aa4490d55803546696a61d1602f5e)), closes [#5268](https://github.com/d0nj/9router/issues/5268)
* **capabilities:** GLM-5.4 accepts image, video and document input ([1c6051a](https://github.com/d0nj/9router/commit/1c6051a90038801092dc9220e1bad54f69f350e8))
* **capabilities:** honor the caps a user declares for a custom model ([0a7a433](https://github.com/d0nj/9router/commit/0a7a433e0f197f6461beef590c32078c341af6bc))
* **chatgpt-web:** send auth headers when downloading generated image files ([33d4997](https://github.com/d0nj/9router/commit/33d4997e7b63697e4c283f7e0b287f8f1020bc09))
* **claude:** align OAuth fingerprint and request shaping with the CLI ([85e9243](https://github.com/d0nj/9router/commit/85e9243fcb7c6aeef537cb9c2d984b1a366b748b))
* **claude:** keep CC native tool names unsuffixed when cloaking ([82d298f](https://github.com/d0nj/9router/commit/82d298f255cb9beb0d648380227197d9b4a8e7e8))
* **claude:** keep signed thinking across turns and signature format changes ([f62c8c0](https://github.com/d0nj/9router/commit/f62c8c04ff07045fbd7e87410bf6569a2f16d3f6))
* **claude:** recover usage locks reset outside 9router ([33d105a](https://github.com/d0nj/9router/commit/33d105a40b6eaa2a258da262075654fa8dc9af4e))
* **cli:** default Claude Code Sonnet to claude-sonnet-5-5 ([201f470](https://github.com/d0nj/9router/commit/201f47008dd73864254204a9be3d2cba8c3eb0c7))
* **codebuddy:** emit a single valid SSE completion ([84fac8c](https://github.com/d0nj/9router/commit/84fac8cef3826b4d7d5b4e2c90caf71ceb958501)), closes [#4640](https://github.com/d0nj/9router/issues/4640)
* **codex:** fail over on startup overload before committing the stream ([6677f5a](https://github.com/d0nj/9router/commit/6677f5abca30d9325ac87d4cd643984357b04355))
* **codex:** omit tool schema regex lookaround ([1eca47b](https://github.com/d0nj/9router/commit/1eca47b448952964c70a134122cce6ba89a160f7)), closes [#6040](https://github.com/d0nj/9router/issues/6040)
* **codex:** recover usage locks reset outside 9router ([64052a9](https://github.com/d0nj/9router/commit/64052a99455f96697f51c04263ab972919bc1865))
* **codex:** return image token usage to clients ([c430752](https://github.com/d0nj/9router/commit/c430752d1642a184dce8ebe23da6c40492252252)), references [#5905](https://github.com/d0nj/9router/issues/5905)
* **codex:** stop in-stream overloads from reaching clients as empty 200s ([33b7b0e](https://github.com/d0nj/9router/commit/33b7b0e758b58567f6fe8b1f0d386a46ffc61b26))
* **codex:** strip unsupported uniqueItems tool schema keyword ([9e44d6c](https://github.com/d0nj/9router/commit/9e44d6cc29ed9ecb29663ea02de71dab9184bc25))
* **commandcode:** seed zai-org/GLM-5.4 so it reaches /api/models and the Combo selector ([5cfa866](https://github.com/d0nj/9router/commit/5cfa866fffd0acbe493316bc16b7989b14dc4680))
* **deps:** bump vulnerable dependencies to patched versions ([63fffba](https://github.com/d0nj/9router/commit/63fffba8793d525bbab7cb173de3bb146a6f18dd))
* **fallback:** back off on provider quota wording the rules table missed ([89cc569](https://github.com/d0nj/9router/commit/89cc56984d7fbbb285274b6a480c5869fff9803e)), references [#5981](https://github.com/d0nj/9router/issues/5981) [#5982](https://github.com/d0nj/9router/issues/5982)
* **gemini:** preserve tool schema property names ([befb210](https://github.com/d0nj/9router/commit/befb210bf30296579d4f0d1293ddce5ec72a6585))
* **headroom:** use the pipx Python environment ([b0b0a4a](https://github.com/d0nj/9router/commit/b0b0a4acfaa917b541d6572a64c04b61ae3ce86e))
* **huggingface:** send fal-ai JSON through the Inference Providers router ([3155c4d](https://github.com/d0nj/9router/commit/3155c4da723d6ac5b005693132ee3c2e9427c7ab))
* **i18n:** persist dashboard language in browser ([3ecbfbe](https://github.com/d0nj/9router/commit/3ecbfbed2e5093b7a9acb084c03a9a742b339bc3))
* **kiro:** send TokenType in catalog refresh for API-key / external-IdP credentials ([ba2bbd6](https://github.com/d0nj/9router/commit/ba2bbd68f18747288e0dfbd8abc9fc3706e5d3ea)), references [#6000](https://github.com/d0nj/9router/issues/6000)
* **kiro:** treat auto as vision-capable and resolve aliases in capacity adapter ([3f10b90](https://github.com/d0nj/9router/commit/3f10b90c0fc83911ebff7440eafcc92c949bd1a1))
* **minimax:** configure the response header timeout for both regions ([3ae3a41](https://github.com/d0nj/9router/commit/3ae3a417d69721d5d996196b99a28084c4ab417a))
* **mistral:** route Vibe allowance via metadata.call_source ([e1dbbd8](https://github.com/d0nj/9router/commit/e1dbbd8235b73c51f590920c5635ab3fbdfccc21))
* **models:** publish limits for custom catalog gateways ([a0cf3dd](https://github.com/d0nj/9router/commit/a0cf3dd60f104e4bcfae6375554bfefaec9d73ea))
* **models:** show custom models in typed pickers ([c93b9db](https://github.com/d0nj/9router/commit/c93b9db3926682b6e582a7515e2ba618161a0fda))
* **muse-web:** seed __Host- cookies host-only so addCookies stops failing ([733afbf](https://github.com/d0nj/9router/commit/733afbf85ec2267a94cad639fa304d5b794a9c1d)), closes [#6016](https://github.com/d0nj/9router/issues/6016)
* **nvidia:** add minimax-m3.1-flash with openai thinkingFormat ([a7cbf25](https://github.com/d0nj/9router/commit/a7cbf2560538552ba7e527bb5ab7dbb22f5a31bf))
* **nvidia:** coerce string-typed tool schema constraints and drop minimax thinking ([4bdec1c](https://github.com/d0nj/9router/commit/4bdec1c8274758e8864f53253bc5c01b9c7ba871))
* **oauth:** catch network and parse errors in refreshKiroToken ([df51ed7](https://github.com/d0nj/9router/commit/df51ed774aecab3c156452cc96bcf750f67075c6))
* **opencode-go:** omit stop for Muse Ember 1.1 Free ([0ebbb1b](https://github.com/d0nj/9router/commit/0ebbb1b9f2e2ff71391c5fa3bab8924fef34588e))
* **pricing:** bill Claude at its published rates, synced from models.dev ([f87e3d0](https://github.com/d0nj/9router/commit/f87e3d0b2d4ec9834344d7206890f1d52082ad41))
* **providers:** lift OpenDesign Go chat-lane reasoning alias ([9fe7ccb](https://github.com/d0nj/9router/commit/9fe7ccb009385b0b80f409da7d7830af74d7b828))
* **proxy:** cap keep-alive and replay stale sockets on the proxy dispatcher ([efd3da3](https://github.com/d0nj/9router/commit/efd3da32d33bf20b6952c0b7527a2cb4cae43909))
* **quota:** handle unreported Ollama Cloud limits ([4a9d3ae](https://github.com/d0nj/9router/commit/4a9d3ae2e90cabe4066e980403208de1e6a9c8b4)), closes [#5025](https://github.com/d0nj/9router/issues/5025)
* **responses:** time out stalled SSE when buffering JSON ([dbbb5c5](https://github.com/d0nj/9router/commit/dbbb5c57211a7e207c14cafa0325cc55f53d8296))
* **rtk:** don't mistake padded numbered lines for git-status porcelain ([590f766](https://github.com/d0nj/9router/commit/590f766b630495b6b679a441daf1e6a620c53080))
* **rtk:** stop lossy filters from dropping content the model needs ([7fa30cc](https://github.com/d0nj/9router/commit/7fa30cc31bb315f02683e0a63c837f9693d644e2))
* **search:** allow the deployment-configured endpoint to be internal ([bb4d86d](https://github.com/d0nj/9router/commit/bb4d86d4d1fe44ba2ff6ec23e78e7518d907fcda))
* **stream:** exempt Ollama NDJSON streaming from the non-SSE guard ([a63ed18](https://github.com/d0nj/9router/commit/a63ed187968b444823b8108b575d55ddc19ac685))
* **stt:** use the Gemini Live wire protocol for audio uploads ([34a5192](https://github.com/d0nj/9router/commit/34a51924cd0afcd07683f6c00925f2d23f040c44))
* **tailscale:** stop pgrep daemon probe matching its own /bin/sh wrapper ([4973acb](https://github.com/d0nj/9router/commit/4973acbe2732a3b3a0de0c502be5869b9012180f))
* **tls:** offer classical curve fallbacks by default ([bcab142](https://github.com/d0nj/9router/commit/bcab1426fdd08a3e00e34864d4acb05c9f7bfdf8))
* **token-saver:** keep Claude identity block first on OAuth nodes ([2328ec9](https://github.com/d0nj/9router/commit/2328ec94616334949e0003545acd5c661b055f49)), references [#5756](https://github.com/d0nj/9router/issues/5756)
* **translator:** close no-input Claude tool calls with "{}" in the OpenAI stream ([f597cd2](https://github.com/d0nj/9router/commit/f597cd2d3ce5645ca29e3fcde4ef9099d69568dc))
* **tts:** clear unavailable account state after successful speech request ([688441c](https://github.com/d0nj/9router/commit/688441c9c661d2f0fedd0f4c3375d1a8be4ec9cd))
* **tts:** use the OpenRouter speech endpoint ([689b213](https://github.com/d0nj/9router/commit/689b213810aaab4e64b9beddad87ead0a8e37aed))
* **tts:** use ttsConfig models and pass body voice to config-driven providers ([ca0a134](https://github.com/d0nj/9router/commit/ca0a13457880c8a2530891e9f9e34186fc200684)), closes [#5987](https://github.com/d0nj/9router/issues/5987)
* **web-fetch:** migrate Firecrawl scrape to v2 ([e3b0ec5](https://github.com/d0nj/9router/commit/e3b0ec5fdf5da23937353ecc8b0d0ad4009625a4))
* **zed:** reject random bytes from the PKCS[#1](https://github.com/d0nj/9router/issues/1) v1.5 decrypt fallback ([25e6794](https://github.com/d0nj/9router/commit/25e679402b5302d460f92fcfccb6a7559028e466))

### Features

* **claude:** ride the Claude Code TLS wire to first-party Anthropic ([e7b88b3](https://github.com/d0nj/9router/commit/e7b88b3e486006c311f4d86036a0b3cc4a950d97))
* **dashboard:** add Reconnect to refresh an OAuth connection in place ([84b8896](https://github.com/d0nj/9router/commit/84b88962266cd41f7fe8dd3bad2b1c7d53662c63))
* **dashboard:** move provider status filter into the header ([5559125](https://github.com/d0nj/9router/commit/5559125abf758b14dc44aed25d4e4144db4a3642))
* **endpoint:** edit API key name and note ([7dc9233](https://github.com/d0nj/9router/commit/7dc923356904702066a4a25460001e37c3d75bc4))
* **endpoint:** per-key usage limits and expiry ([8c6fb55](https://github.com/d0nj/9router/commit/8c6fb55a844c746cb01ddfcf3c682cad8f97c891))
* **google-ai-plan:** add Google AI Ultra plan provider via Gemini Interactions ([a8dada6](https://github.com/d0nj/9router/commit/a8dada61db952f130bb5e0e9e6b2768a44d2a7c4))
* **google-ai-plan:** re-enable provider and add Flash-Lite capabilities ([d661a58](https://github.com/d0nj/9router/commit/d661a58a3f1976f6890e81eb97eeeccea560fbb0))
* **i18n:** translate combos and token-saver UI ([db7fe8b](https://github.com/d0nj/9router/commit/db7fe8b125e9bdad4ee74dbe9890325bc46967f3))
* **media-providers:** toggle provider connections from cards ([0e7592c](https://github.com/d0nj/9router/commit/0e7592cb8a5fc038dbda3b71ea80ae582cbdc534))
* **minimax:** discover MiniMax models live and keep their own limits ([bf0ad38](https://github.com/d0nj/9router/commit/bf0ad380ad79bce536ed13fa599b394d1bd54b93))
* **minimax:** support M4 on the direct API-key providers ([7bf4dac](https://github.com/d0nj/9router/commit/7bf4dac6fa21a92e9f165e535b883e051174385b))
* **oauth:** add OpenCode Console sign-in for Go and Zen ([3fd1242](https://github.com/d0nj/9router/commit/3fd1242cead5f0f565717b1e0b069db44cb51d3e))
* **opencode-go:** add Jev System One support ([78b8493](https://github.com/d0nj/9router/commit/78b84935d718c7fdd78c332c7d71c50b784ebebb)), closes [#5908](https://github.com/d0nj/9router/issues/5908)
* **providers:** prefill new connection name with next free index ([ae326ab](https://github.com/d0nj/9router/commit/ae326ab0753ddb5af39fc34422c455ffeaa31f1a))
* **rtk:** add pytest and go test filters that keep failures verbatim ([68e4d26](https://github.com/d0nj/9router/commit/68e4d26e9734338b9007da21083b6c4fd123148e))
* **rtk:** add upstream-safe normalization and exempt Read results ([7f62168](https://github.com/d0nj/9router/commit/7f6216808f1a6f7d08e439e06c52a381f7de3353))
* **search:** add Desearch web search provider ([99cbcc8](https://github.com/d0nj/9router/commit/99cbcc8afe444f15044bc876d34f044b05e766ca))
* **ui:** add a clear button to Input ([ec3120c](https://github.com/d0nj/9router/commit/ec3120ce577a6c4dcb7c1dcbc4e6aac301d94079))
* **usage:** restyle usage tables in liquid glass and sync selects ([2e06cdd](https://github.com/d0nj/9router/commit/2e06cddc190cd82102dd00ad7c068c18c06e04f3))
* **xai:** add Grok speech synthesis and file transcription ([daba1e0](https://github.com/d0nj/9router/commit/daba1e00eca6994c7963a7a798d514e8f01c54c9))

# v0.6.1 (2026-12-11)

## Features
- **Google AI Plan**: add the `google-ai-plan` (`gaip`) OAuth provider that serves Gemini 4 and Flash-Lite from a Google AI Ultra allowance through Gemini Interactions — PKCE + OIDC sign-in with a per-sign-in DPoP key bound to the refresh token, Gemini-shaped routing with thought signatures replayed across turns, a billing fence that sends only the plan bearer, Google's 429/403 error matrix, and a dashboard Test that probes the plan quota.
- **OpenCode Go / Zen**: add OpenCode Console sign-in (device code) as a second auth mode next to API keys; tokens refresh through the Console and the access token is used as the inference bearer.
- **MiniMax**: discover models live from the OpenAI and Anthropic model endpoints (cached 10 minutes per connection, static list as fallback), publish them in `/v1/models` with MiniMax's own output limits, and add MiniMax-M4 (1M context, 262144 output) plus M3.1 Flash to the API-key catalogs.
- **API keys**: per-key usage limits in USD or tokens per period (daily/weekly/monthly) and optional expiry — `/v1` answers `401 key_expired` / `429 quota_exceeded` with `x-should-retry: false`; edit a key's name and note, and see a usage meter on each key row.
- **TTS**: add Eleven v4 Turbo and Fish Audio Drama 3, and accept the voice from the request body.
- **Dashboard**: liquid-glass restyle across usage, endpoint, provider, combo, quota and CLI tool screens with polished mobile layouts; provider status filter moved into the header; clear button on inputs; new connections prefilled with the next free `<provider> <n>` name; toggle media provider connections from their cards.
- **i18n**: translate the Combos and Token Saver pages (vi, zh-CN, id, th), including placeholders, titles and aria labels.

## Fixes
- **Auth**: release a 429 lock as soon as a fresh usage read shows quota is back (reset or bought outside 9Router), and run Claude/Codex lock probes in the background while another account serves; 401/403 and soft failures keep the lock.
- **Claude**: probe the live OAuth usage endpoint to clear locks reset in claude.ai or Claude Code (at most once per connection every 5 minutes), and clear model locks after the dashboard reset consumes a grant.
- **Token Saver**: keep the Claude Code identity block first on single-block system prompts so OAuth-backed Anthropic nodes stop 429-locking Opus/Sonnet.
- **Codex**: hold the Responses handshake through `response.metadata` so an in-stream overload fails over or returns a real 503 instead of an empty 200; strip regex lookahead/lookbehind from tool schema `pattern` that Codex rejects.
- **Responses**: time out stalled upstream SSE while buffering a JSON reply and return a routable 504 so combos fall back (default 120s, `RESPONSES_JSON_IDLE_TIMEOUT_MS`).
- **OpenRouter**: route TTS through `/api/v1/audio/speech` and return the binary audio with the upstream content type.
- **OpenCode Go**: omit `stop` when forwarding requests to Muse Ember 1.1 Free so the upstream accepts clients that send stop sequences.
- **Headroom**: resolve the pipx venv before probing so extras detection and install target the right Python, and handle paths with spaces.
- **Security**: bump node-forge, dompurify, ws, cross-spawn and minimatch to patched versions; `npm audit` is clean for root and CLI.

# v0.5.131 (2026-12-09)

## Features
- **Claude**: ride the Claude Code TLS wire to first-party Anthropic — replay the captured ClientHello and handshake through wreq-js and write request headers in Claude Code's order and casing, falling back to the native path while wreq-js loads or when a TLS-inspecting proxy makes the handshake fail; bump wreq-js to 3.3.0 and reinstall a runtime copy below the declared floor instead of importing it.
- **xAI**: add Grok speech synthesis and file transcription.
- **Search**: add the Desearch web search provider.

## Fixes
- **Claude**: keep signed thinking across turns and signature format changes — recognise the CAIS/CAQS envelope, stop dropping signed-but-textless blocks Anthropic accepts, remember signatures issued through the gateway so a future format replays without a code change, keep signed thinking server-side for clients that only receive reasoning text, and resend once without restored blocks when Anthropic rejects them.
- **OpenDesign Go**: lift the chat-lane reasoning alias so `delta.reasoning` reaches OpenAI-shaped clients as thinking, matching the Responses lane.
- **Codex**: strip the unsupported `uniqueItems` tool schema keyword on dispatch; return image token usage in JSON, the final streaming done event and binary response headers.
- **Muse Web**: seed `__Host-` cookies host-only so Chrome stops rejecting the whole `addCookies()` batch with "Invalid cookie fields".
- **Mistral**: route Vibe-scoped keys through `metadata.call_source = "vibe_code"` so requests bill against `vibe_budget` instead of failing with HTTP 402 once `api_budget` is exhausted.
- **Tailscale**: probe the daemon with `execFileSync` so pgrep no longer matches its own `/bin/sh` wrapper on dash systems, restoring Enable and the watchdog.
- **TTS**: fall back to `ttsConfig.models` and forward the body voice for config-driven providers such as Fish Audio, and clear the unavailable account state after a successful speech request.
- **STT**: use the Gemini Live `BidiGenerateContent` wire protocol for audio uploads — stream PCM as `realtimeInput.audio`, wait for the `setupComplete` ack, close with `audioStreamEnd`, and register `gemini-3.5-transcribe-live` with TEXT response modality.
- **HuggingFace**: send fal's own JSON through the Inference Providers router for `fal-ai` paths while self-hosted endpoints keep the legacy `{ inputs }` payload and binary reply.
- **Kiro**: send `TokenType` in catalog refresh for API-key and external-IdP credentials so the live catalog populates instead of falling back to the static one.
- **Capabilities**: GLM-5.4 accepts image, video and document input; honor the capabilities a user declares for a custom model by reading the `customModels` kv scope server-side and applying only explicit booleans.
- **Models**: show registered custom models in typed pickers by filtering the catalog and registrations by the requested kind before deduplicating.
- **Fallback**: back off on provider quota wording the rules table missed — `rate_limit_exceeded`, tokens/requests per minute and "exceeded your current quota" now lock the model and skip the throttled member instead of retrying it for the whole quota window.
- **Proxy**: cap keep-alive and replay stale sockets on the proxy dispatcher.

# v0.5.128 (2026-12-05)

## Features
- **RTK**: add pytest and `go test -json` filters that keep failures verbatim (whole FAILURES/ERRORS section, every line of a failed test, package and build errors) while dropping passing output; normalize ANSI/OSC, carriage-return redraws and trailing blanks upstream-style, and exempt Read/read_file/view results so a later Edit still matches the bytes on disk.
- **Dashboard**: add Reconnect to an OAuth connection — rerun the provider login and write the new tokens onto the same row, keeping id, name, priority, settings and clearing stale errors and locks.
- **OpenCode Go**: register `jev-1.14` as a System One model and route `/v1/systemone` through the Go lane.

## Fixes
- **Claude**: keep one device and account uuid per connection — the uuid read from the OAuth profile, cached 12 hours — so a token refresh no longer looks like a new machine, and UA, entrypoint and billing stay identical.
- **Claude**: add the Claude Code identity line for other clients, keep native tool names unsuffixed, and close empty tool calls with `"{}"`.
- **Claude**: drop what Anthropic 400s on — forced `tool_choice` with thinking, `top_k`, invalid `top_p` — falling back to `auto` where thinking cannot be disabled.
- **Claude**: advertise 2.1.337 and its measured betas, keep `Accept: application/json` while streaming, and lock a unified 429 only for its real reset window.
- **Pricing**: bill Claude at its published rates (Sonnet 5.5 cache reads, Fable 5.1, Opus 5/4.8/4.7, Mythos 5.x), bill 1-hour cache writes at 2x input, apply the long-context tier, and keep models.dev costs in the daily catalog sync.
- **Command Code**: seed `zai-org/GLM-5.4` so `/api/models` and the Combo selector list it, and advertise the enforced 200K output cap instead of 384K on the generic fallback.
- **NVIDIA NIM**: coerce string-typed numeric schema constraints so tools no longer return an empty completion, drop `thinking` for minimax, and add `minimax-m3.1-flash` with the OpenAI thinking format.
- **Antigravity**: mirror native request identity (`trajectory_id`, step labels, Claude tool-result turns), bound upstream 429 re-sends and answer an identical refused body locally, preserve inline text attachments with their charset, restore persisted Gemini tool signatures, and strip Claude Code/Codex/ZCode identity lines that trigger fake 429s.
- **Codex**: hold the Responses handshake so a startup overload can rotate accounts before the stream is committed, and probe the usage endpoint to clear locks reset outside 9Router.
- **Kiro**: treat `auto` as vision-capable, resolve provider aliases in the capacity adapter, and catch network/parse errors in `refreshKiroToken` instead of returning an empty 500.
- **Gemini**: walk schema nodes and property maps separately so a parameter named `required`, `items` or `properties` is no longer dropped, and keep only fields the proto defines.
- **Stream**: exempt Ollama's native NDJSON streaming from the non-SSE guard, so `ollama.com/api/chat` streams again while HTML error pages stay blocked.
- **TLS**: default to `X25519:P-256:P-384` so networks that reset the PQ-hybrid ClientHello still connect; `NINEROUTER_TLS_ECDH_CURVE` still wins.
- **Azure**: add opt-in deployment pools — publish every active deployment in `/v1/models` and route a request to the connection that serves it.
- **CodeBuddy**: emit exactly one `[DONE]` and normalize finish reasons without inventing success after an upstream error.
- **MiniMax**: configure the response-header timeout for both Code regions and surface a connect timeout as a timeout, not a client abort.
- **Models**: publish context and output limits for custom catalog gateways, recognize hyphenated GLM ids, and bump the catalog schema so the next sync repopulates them.
- **Quota**: classify unreported Ollama Cloud limits as unknown, exclude them from bulk enable/disable, and keep undated accounts in order when sorting by reset time.
- **Search**: let the deployment-configured SearXNG endpoint (loopback or private network) pass the SSRF guard while client-supplied URLs and redirects stay re-validated.
- **Web Fetch**: move Firecrawl scraping to v2 and reject the unsupported plain-text format locally.
- **Zed**: require the PKCS#1 v1.5 fallback to yield 16+ printable ASCII characters, so random bytes are no longer accepted as an access token.
- **CLI**: default Claude Code Sonnet to `claude-sonnet-5-5` ahead of the 4.5 retirement.
- **Dashboard**: persist the chosen language in the browser and fall back to the cookie, then English.
- **Build**: re-export `getCodexUsage` so the CLI build resolves the import used by Codex quota recovery.

## [0.5.129](https://github.com/d0nj/9router/compare/v0.5.128...v0.5.129) (2026-11-27)

### Bug Fixes

* **antigravity:** restore persisted Gemini tool signatures ([fe19cd2](https://github.com/d0nj/9router/commit/fe19cd2c702c586493bdc1c9ae39e3fd3d931818))

# v0.5.128 (2026-11-26)

## Features
- **Providers**: merge upstream `v0.5.123` — OpenDesign Go, DeepRelay and QwenCloud join `zcode`/`awsquick`, plus Codex GPT 6.2 Sol/Astra, ElevenLabs live TTS models, NVIDIA NIM embeddings with `input_type`, the Kiro CreateResponse fallback on 429, and Antigravity Gemini 4 Hydrogen with 1M-output CONTINUATION hops

## Fixes
- **Antigravity**: adopt upstream's tier resolution, client identity (Hub 2.33.0) and fake-429 fixes, keeping this fork's native Gemini `thinkingLevel` and thinking-off tier selection for quota routing
- **Providers**: keep `awsOidcFetch` for AWS SSO OIDC refresh so Kiro IDC and AWS Quick still connect behind RST-shaped networks

# v0.5.127 (2026-11-23)

## Fixes
- **AWS Quick OAuth Refresh & Quota**: wire `AWSQuickExecutor.refreshCredentials` (which was inheriting `BaseExecutor`'s no-op `return null`), classify permanent `invalid_grant` / revoked refresh token errors in `refreshAwsQuickToken` via `classifyOAuthRefreshError`, and surface unrecoverable refresh errors cleanly from `/api/usage/[connectionId]`

# v0.5.126 (2026-11-23)

## Features
- **AWS Quick Quota Tracker**: add `awsquick` to the Quota page via `features.usage` / `features.usageApikey`, fetching `POST /integration/quick-work/user-info` (`{"excludeUserInfo": true}`) with `GET /agenticmetering/v1/get-available-entitlement-units` fallback to display Monthly (`units`), Session, and Overage quotas with reset countdowns and plan labels

# v0.5.125 (2026-11-23)

## Fixes
- **AWS Quick**: detect `usageLimitExceeded` / `BLOCKED_*` `usageSummary` entitlements and other stream/non-stream error frames, peek the initial stream before returning HTTP 200 so pre-content failures become proper HTTP 429/403/502 errors with `resetsAtMs` (triggering account/combo fallback instead of ending OpenAI SSE streams without `finish_reason`), and return structured `{ status, message, resetsAtMs }` from `parseError`

# v0.5.124 (2026-11-22)

## Fixes
- **AWS Quick**: merge `messageStop` and `metadata.usage` into the terminal OpenAI SSE chunk so `stream.js` records real `IN`/`OUT` token counts instead of `OUT 0 · estimated: true`, normalize streamed `tool_calls` indices sequentially from `0`, and enable `display: "summarized"` for adaptive thinking so reasoning streams without multi-second TTFT stalls

# v0.5.123 (2026-11-22)

## Fixes
- **AWS Quick**: satisfy the DataPlane's `system[0]` 128-char prefix allowlist so `bedrock-proxy` / `bedrock-proxy-stream` requests succeed instead of returning `"This client is not supported for this request."`, merge parallel tool results into one user turn, map `reasoning_effort`/thinking and `reasoningContent` deltas, preserve `contentBlockIndex` on streamed tool deltas, and omit unsupported `temperature`/`top_p` on adaptive-thinking models

# v0.5.122 (2026-11-22)

## Fixes
- **AWS Quick**: decode `application/vnd.amazon.eventstream` binary stream frames and `eventType`/`payload` events, add `x-amzn-quick-atype: ufg`, omit `apiType` on streaming requests, unwrap `responseBody`, and surface `AccessDeniedException` / string `responseBody` errors instead of returning empty 0-token completions

# v0.5.121 (2026-11-22)

## Fixes
- **AWS Quick OAuth**: authorization codes are JWTs, so the generic `/exchange` handler was misclassifying them as pasted access tokens and saving a dead `access_token` connection; they now go through the provider's token exchange and keep the discovered tenant URL

# v0.5.120 (2026-11-22)

## Fixes
- **Next.js**: bump to 16.4.6 (and `eslint-config-next` to match) for the upstream security fixes
- **AWS Quick OAuth**: fall back to `oidc.<region>.api.aws` when the legacy `oidc.<region>.amazonaws.com` endpoint is unreachable, add a 15s timeout, and surface the underlying network error in the message
- **AWS Quick OAuth**: use native undici for AWS SSO OIDC calls so the patched fetch dispatcher cannot trigger `ECONNRESET`, and register the public client with the `127.0.0.1` loopback redirect AWS requires
- **AWS Quick OAuth**: fix the two-stage sign-in — the first loopback callback carries only the tenant URL, so it is now resolved into the OIDC authorize URL (with the registered `client_id`) before exchanging the second callback's code; a manual paste path works when 9Router runs away from the browser
- **CI**: build and publish only on `v*` tags, amd64 only, with a Buildx cache and no upstream workflows

## Features
- **AWS Quick**: add the `awsquick` (`awsq`) provider with a full sign-in flow — Quick discovery page → loopback callback (captures the tenant DataPlane URL) → AWS SSO OIDC authorization code + PKCE → token exchange and refresh — plus routing through the tenant Bedrock proxy (`/integration/quick-work/bedrock-proxy` and `-stream`) with the exact Quick desktop headers; the catalog covers the Claude, Nova, GPT, Gemma and regional inference-profile models observed in the app
- **Gemini 4 Hydrogen**: add the Gemini API model and Antigravity low/medium/high/xhigh tiers, with high as the default alias; route each tier against its own quota and preserve xhigh thinking on the Gemini wire

# v0.5.123 (upstream, 2026-11-22)

## Features
- **Antigravity**: add Gemini 4 Hydrogen in low/medium/high/xhigh tiers plus a bare alias resolving to high, and track the tiers in the usage quota list; run CONTINUATION hops so a `max_tokens` above 64K can reach 1M output in one turn. Hydrogen is the only Gemini 4 model with an xhigh thinking level, so `xhigh` is advertised for Hydrogen only and downgrades to `high` on Carbon/Argon.
- **Antigravity**: lead every generation request with the official 2.33.0 agent identity inside `systemInstruction`, keeping the client's own prompt after it and skipping the block when the prompt already carries it, so AG MITM traffic is not duplicated.
- **Kiro**: fall back to CreateResponse (`/v1/responses`) when `/generateAssistantResponse` answers 429 `USER_REQUEST_RATE_EXCEEDED` — conversation state, tool results, images, tool specs and thinking config are converted, and both streaming and non-streaming clients keep working (`NINEROUTER_KIRO_CREATE_RESPONSE=auto|always|off`). The bearer token only follows the connection region when it is a Kiro-served runtime region.
- **OpenDesign Go / DeepRelay**: add OpenDesign Go (OpenAI, Anthropic and Responses lanes over one `sk-amr` key, credits parsed as BigInt, quota read through a control key that is stripped from API responses) and DeepRelay (wallet balance, hourly burn rate and best-effort spend history) with quota tracking; Synthetic quota now also reports the subscription, hourly search and weekly pool from `/v2/quotas`.
- **Codex**: add GPT 6.2 Sol and Astra with their `[1m]` variants.
- **ElevenLabs**: offer the current TTS models (v4, v4_turbo, flash v2/v2.5, multilingual v2, v3) and `scribe_v3` for STT, load the TTS list live from `/v1/models` with a 24h per-key cache, honor the OpenAI-style `voice` field, and pass `response_format`, `language`, `voice_settings`, `seed`, text normalization and pronunciation dictionaries through. ElevenLabs 400/404/422 answers stay request-scoped instead of locking the account.
- **NVIDIA NIM**: register the 8 live embedding models and support `input_type` (`query`/`passage`) for the asymmetric ones, with a dashboard select rendered only for models that declare it.
- **Token Saver**: add the REA allow prompt toggle — strips the built-in security-policy paragraphs from CLI system prompts and appends shared REA guidance for every wire format (claude/openai/responses/gemini/kiro); fail-open, idempotent and off by default.

## Fixes
- **Kiro**: identify as Kiro IDE 1.4.154 on inference, token refresh, model catalog, usage, profile lookup and API-key validation — Kiro's client-version gate rejected the old `kiro-ide/1.0.0` / `KiroIDE-0.10.32` identities with "This version of Kiro is no longer supported" (#5613). All callers now share one identity builder, so they cannot drift apart again.
- **Antigravity**: correct the model ids and thinking tiers — Carbon, Argon and Hydrogen default to high and Claude 5.5 to medium, Sonnet/Opus 5.5 gain their `max` tiers, the Gemini 4 Neon family is added, and quota lookups, MITM slots and CLI menus follow the new ids.
- **Antigravity**: align the client identity with the live Hub (2.33.0) and keep the incoming User-Agent shape, so `antigravity/hub/<version>` keeps its `hub/` segment and platform suffix; streaming calls carry `Accept: text/event-stream` again.
- **Antigravity**: stop the fake 429s — remove the seven Hermes Agent prompt lines and rewrite the OpenClaw header that make the backend answer a request-scoped 429 with quota available, classify a bare 429 as a request-scoped 400 instead of quota exhaustion, read upstream error bodies once on the DNS-bypass path, and retry a refused prompt with its system text moved into the first user turn.
- **Antigravity**: resolve the dashboard model list from the per-account `v1internal:fetchAvailableModels` catalog with the Hub fingerprint headers, falling back to the static registry rows.
- **Cloudflare AI**: drop the Workers AI models retired on 2026-11-20 (HTTP 410) plus the ids that never existed in the live catalog, and add the recommended replacements (`deepseek-v4.1-flash-1017`, `gemma-4-26b-a4b-it`, `qwen3.8-27b`, `glm-5.3`, `gpt-oss-120b/20b`, `llama-4-scout-17b-16e-instruct`); add the `clef`, `clef-omni` and `clairic` System One models with a custom `upstreamModelId`.
- **System One**: unwrap Cloudflare's `result` envelope so answers reach clients and usage is recorded for Cloudflare models.
- **Translator**: strip the per-turn `x-anthropic-billing-header` line from system text before it is merged into the cached Claude prompt, so a session's prompt cache is no longer split in two (#5739).
- **Alibaba Token Plan**: add claude/openai transports for `alitp-intl` and `qwencloud` to skip translation, handle the cache accounting pattern in `mergeUsage`, canonicalize usage in `formatDoneLine`, and add 10 models (`qwen4-max`, `glm-5.3`, the deepseek variants) with provider-specific capabilities.
- **NVIDIA NIM**: advertise tools and the 1M window for hosted Nemotron 3 Ultra, which accepts a 1M prompt and completes tool-calling rounds.
- **Kimi**: recognize the `k3.1-pro` and `k3.1-pro-highspeed` Code ids with the K3.1 Pro profile (1,048,576 context, 131,072 output, thinking, vision and video input).
- **Mistral**: emit a string `text_delta` for array content chunks and route thinking parts to `thinking_delta`, so Claude-format clients stop receiving arrays and leaked reasoning; advertise the 1M window for the native Large 4 ids.
- **OpenCode Go**: send `x-opencode-session` on the key-validation probe, derived from the key with SHA-256 and never logged, so wrong keys no longer look valid.
- **Qoder**: sign image uploads over the ASCII multipart length while the body-integrity headers keep describing the binary body, so uploads no longer return 403.
- **Models**: strip a trailing thinking-level override like `(max)` from combo seats before the capability lookup, and add the missing OpenCode free models with a live resolver for their catalog windows.
- **Usage**: format billion and trillion token counts with K/M/B/T units and boundary promotion, so labels no longer overflow the chart axis (#5670).
- **Proxy Pools**: upload the Cloudflare worker as a hand-built multipart body with an explicit boundary and Content-Type, instead of a `FormData` the patched fetch serialized as `[object FormData]` (415); add the missing id on the status filter select.
- **CLI Tools**: configure Pi model input, reasoning and thinking-level maps from `/api/models` caps while leaving unsupported levels unset; offer commandcode and claude live catalogs in the Combo and CLI-tool pickers from one shared provider list.
- **i18n**: translate the leftover Vietnamese quota labels, status messages and auth hints to English.

# v0.5.119 (2026-11-11)

## Features
- **Synthetic**: add Synthetic (`syn`) — OpenAI-compatible upstream on `api.synthetic.new` with the always-on `hf:` models as a static fallback, model passthrough, live model discovery, and a usage tracker reading `GET /v2/quotas`
- **Claude**: add Claude Fable 5.2 ($8/$40) as the Fable flagship and `claude-haiku-5-5` ($0.10/$0.50, 1M/128K); the advertised Claude Code version now auto-tracks the latest npm release (floor 2.1.322, pin with `CLAUDE_CLI_VERSION`), and the dashboard lists live models through the OAuth bearer
- **Antigravity**: add Gemini 4 Carbon in low/medium/high tiers plus a bare alias resolving to medium, and track the tiers in the usage quota list
- **CommandCode**: add `google/gemini-4-carbon` and `claude-fable-5-2`, and resolve the model list from the CLI's live catalog (`GET /provider/v1/models?view=client`) in the dashboard and `GET /v1/models`
- **ClinePass**: add a quota tracker mapping the five-hour/weekly/monthly plan windows into the usage-limits dashboard
- **Proxy Pools**: All/Enabled/Disabled status filter and Shift+click range selection; bulk actions and Select All now target only visible rows
- **Models**: `/v1/models` publishes `thinking_levels`, and opencode settings derive the effort variants from the same source

## Fixes
- **Transport**: keep undici on 7.30.2 — undici 8 requires Node 22.19+, so 0.5.116 crashed every outbound `fetch` on older runtimes (`createZstdDecompress.bind` is undefined below Node 22.15). 7.30.2 carries the same security fixes and the stale-socket/happy-eyeballs transport work.
- **Node floor**: declare `engines.node >= 20.18.1` in both packages (the root manifest had none, the CLI claimed `>=18`).
- **SenseNova**: add `sensenova-intl` provider on `token.sensenova.ai` for international keys (the `.cn` host returns 401 Forbidden for them)
- **Claude**: retire Fable 5.1 from the claude, GitHub Copilot and OpenCode Zen catalogs now that 5.2 replaces it; the capabilities and pricing rows stay so an existing `claude-fable-5-1` config still translates and bills correctly
- **Claude**: rename `tool_reference` blocks when cloaking tools, so tool search stays enabled instead of 400-ing and resending every definition each turn
- **Pricing**: bill gemini-4 models at their real rate ($2/$10 instead of the generic `gemini-*` $0.50/$3.00) across commandcode, antigravity and vertex ids
- **Stream**: emit a single framed `[DONE]` sentinel in passthrough streams instead of `data: [DONE]data: [DONE]` (strict SSE clients errored out)
- **OpenCode**: keep the selected Proxy Pool on the wreq-js transport, with the session cache keyed by proxy so rotation takes effect; retry the free-lane "overloaded" 429 with backoff and drop rejected session ids
- **Qoder**: keep catalog entries marked `enable:false` (still usable in the IDE) and sync upstream display names
- **Codex Image**: send GPT Image edits to the native `images/edits` endpoint, and fall back to `gpt-5.6-terra` when the account rejects `gpt-6-sol` before it locks the model
- **Codex**: advertise Codex CLI 0.167.1 — the backend rejects `0.159.0` identities with 400
- **STT**: build multipart bodies with undici's `FormData` so fetch serializes the file and model fields instead of sending `[object FormData]`
- **Muse Web**: accept Cookie-Editor JSON exports for credentials, normalized on read
- **Fal**: validate new API keys through the model catalog instead of failing with "Provider validation not supported"
- **NVIDIA NIM**: strip the params NIM 400s on, enable `dropClientMetadata`, cap the connect timeout, add the current catalogue, and cool down degraded clusters for 15m
- **Compatibility**: advertise zstd only when the runtime can decode it (Node < 22.15 returns raw compressed bytes)
- **Translator**: always emit `tool_result.is_error` for the Zed Anthropic wire, which 400s without it
- **Translator**: show SearXNG in the combo Web Search model picker by deriving the no-auth list from the full registry
- **Antigravity**: drop `~optional` from tool schemas (400 Unknown name)
- **Quota**: catch a Claude reset missed between auto-ping ticks and retry it after the failure cooldown
- **Routing**: route bare `claude-*` ids to Claude OAuth when no anthropic connection is active
- **Usage**: display Claude `output_tokens` in request details instead of 0
- **Synthetic**: validate keys through `/v2/quotas` (the public `/openai/v1/models` answers 200 for any Bearer value, so a revoked key was stored as valid) and route the Test button through `validateUrl` instead of answering "Provider test not supported"
- **Xiaomi Token Plan**: replace the retired catalog (`mimo-v2.5-pro/flash`, `mimo-v2-pro`, `mimo-v2-omni`, `mimo-v2-tts` and the `mimo-v2.5-pro-claude` alias) with `mimo-v2.6-pro`, `mimo-v2.6-flash`, `mimo-v2.5-asr` and the three TTS variants, whose ids resolve upstream
- **Usage**: show usage for a MiniMax Code desktop lease connection (`authType: "mcode-lease"`) in Provider Limits and the usage route, and forward `authType` through the dispatch so lease mode is detected instead of answering "Usage API not implemented"
- **Dashboard**: replace the custom model capability toggle with an explicit Model type selector (Chat / LLM by default) — enabling Speech to text no longer flips a chat model to STT and drops it from Available Models (#5602)
- **UI**: link explicit input ids to their labels

# v0.5.116 (2026-11-08)

## Features
- **CommandCode**: align data bridge with official CLI v1.88.5 and add credential auto-import
- **Antigravity**: track and display a separate Gemini 4 Argon weekly/session quota
- **Codex Image**: add GPT Image 2.6 models (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`)
- **SenseNova**: add `sensenova-6.8-flash` and `glm-5.3`

## Fixes
- **Transport**: claude provider survives DPI-shaped networks (happy-eyeballs, undici 8, configurable TLS curve)
- **Lazy Runtime**: fix lost named exports when loading CJS deps from the runtime dir
- **OpenCode Go**: send Claude reasoning on the Messages transport
- **Codex Image**: use native OAuth image generation safely
- **Thinking**: keep thinking config on OpenAI tool-result turns (#5171)
- **OpenCode Free**: alias "terminal" tool names the free tier 429-rejects (#5319)
- **TTS**: list public voices without dashboard self-fetch auth (#1551)
- **Translator**: retain Claude cache markers for DashScope targets (#2069)
- **CLI**: launcher startup ~2.5x faster via PID-file process handling
- **Gemini**: send concrete MIME for remote images instead of `image/*`
- **Translator**: keep all Gemini tool results and follow-up parts (#2393)
- **Codex Image**: drop `reasoning.effort` on tool requests, surface real upstream errors
- **CLI**: ship `deepseek-pow-hash.js` next to the PoW worker (#5460)
- **Web Fetch**: forward the selected output format to Jina and Tavily (#2239)
- **Kiro**: stop splicing unserved regions into service hostnames; add `KIRO_INTEGRITY_GATE=off`
- **Thinking**: preserve explicit DeepSeek thinking budgets on compat nodes (#5108)
- **Tray**: report a tray that never started instead of claiming success
- **Fetch**: stop reusing dead keep-alive sockets silently dropped by upstream edges
- **CodeBuddy**: preserve client system prompts and sanitize CLI agent identity (intl WAF)
- **OpenCode Go**: use current inference endpoints (`/zen/go/v1` retired)
- **CLI Tools**: Add All Active Models now includes no-auth, alias and custom models (#5449)
- **Runtime**: pass `--global=false` so npm hooks can't create stray global installs (#5443)
- **Dedupe**: drop `tool_reference` blocks naming tools stripped by MCP dedupe (z.ai 400)

# v0.5.112 (2026-10-28)

## Features
- **MiniMax Code**: add lease auth mode that rides the desktop app's sign-in through a named-pipe/unix-socket broker (length-prefixed JSON protocol, broker-owned token refresh — no refresh token held locally since MiniMax tokens are single-use), with a dashboard lease button and usage attribution
- **Nace Drex**: add the `nace` provider to the System One lane with `drex`, `drex-v2.0` and `drex-max`
- **CommandCode**: align request headers with the official CLI 1.88.0 through a shared `commandCodeHeaders` service
- **Codex**: add `gpt-6.1-terra` (responses-lite lane, GPT-6-Lite thinking levels)

## Fixes
- **NVIDIA NIM**: normalize assistant `reasoning` aliases to `reasoning_content` before forwarding, avoiding NIM's duplicate-field 400 when clients send both.
- **Lazy Runtime**: make the on-demand wreq-js/playwright-core installer work inside published builds — fetch `createRequire` at runtime instead of the bundler-stubbed static import, mark the runtime-dir `import()` calls `webpackIgnore` so file URLs are not captured as bundle chunks, anchor npm to the runtime dir with a minimal `package.json`, and wipe + reinstall once when npm exits 0 on a partially-extracted package (#5245)
- **Docker**: bake `wreq-js` and `playwright-core` into the runner image's `node_modules` (builder-stage isolated install) so OpenCode Free resolves without runtime downloads (#5245)
- **Chat**: surface upstream SSE `error` frames in non-streaming responses — answer with the upstream status (4xx/5xx) and message instead of swallowing them into a generic 502
- **Translator**: enforce Gemini protobuf type predicates on schema `items` and `properties` instead of forwarding shapes the upstream would silently mistype
- **Providers**: keep full `LLM|id|secret` (Muse) key strings opaque in bulk-add instead of splitting on the first pipe into name/key, auto-naming them LLM 1, LLM 2, …
- **DeepSeek**: replace the vendored PoW hash implementation with a noble-hashes keccak port (DeepSeekHashV1, SHA3-256 with round 0 skipped), shrinking `deepseek-pow-hash.js` by ~430 lines
- **GitHub Copilot**: apply Claude 5.5 thinking rules to Copilot's dotted model ids (`claude-opus-5.5*`, `claude-sonnet-5.5`) and make `claude-haiku-5.5` adaptive-only on its Anthropic-native shim, whose budget-shaped thinking comes back 400

# v0.5.111 (2026-10-26)

## Features
- **Ollama**: add `ollama-local` TTS provider serving the Phonon family (15 tags, 38 preset voices), normalizing the requested format to wav/pcm, falling back to an installed tag and the `default` voice, and wrapping raw PCM in a WAV header so the dashboard can preview it
- **Ollama**: add `ollama-local` embedding adapter for `/v1/embeddings`, normalizing a saved host that carries a `/v1` or `/v1/embeddings` suffix and sending a bearer token only when an API key is configured; catalog the 14 embedding model families with their dimensions
- **Providers**: add Runcrate (`rc`) — OpenAI-compatible upstream serving DeepSeek, GLM, Qwen and gpt-oss models, validated through `GET /api/v1/billing/balance` because the public `/v1/models` answers 200 for any key
- **CommandCode**: add Kimi K3.1 Pro to the catalog with the upstream id kept verbatim, riding the existing NDJSON `/alpha/generate` lane
- **OpenCode Go**: add Kimi K3.1 Pro on the chat lane with vision/video input, 1,048,576 context, 131,072 max output and dedicated K3 pricing

## Fixes
- **CLI Tools**: stop the Pi card from resetting every `contextWindow`/`maxTokens` in `~/.pi/agent/models.json` on Apply, add per-model context-window and max-output selectors, and sanitize corrupt cap values instead of writing them back
- **CLI Tools**: treat `name === id` as unset on Apply so a hand-edited Pi model label is no longer overwritten
- **OpenCode**: normalize a caller tool that collides with the OpenCode fingerprint in place (keeping the caller's name and adopting the fingerprint schema) instead of aliasing it to `<name>_client` and restoring it on the response (#4971, #5011)
- **OpenCode Free**: restore the free tier by sending the TLS ClientHello the upstream accepts (via optional `wreq-js`, fail-open to native fetch), minting session ids from the current time instead of a sha256 digest, and always pairing the CLI `<env>` system marker with a declared tool list
- **OpenCode Free**: cap the published context window of `oc/deepseek-v4.1-flash-free` at 330k so clients compact before the backend's limit (#5097)
- **Translator**: convert `image_url` parts inside `role:"tool"` messages to Claude image blocks instead of forwarding them verbatim and failing with a 400 (#5125)
- **Headroom**: compress only text leaves and copy them back into the original fields, preserving native Claude documents, tool-use ids/inputs, tool results, signed thinking, citations and cache controls (#4670)
- **DeepSeek**: send `deepseek-flash` upstream for `deepseek-v4.1-flash`, whose catalog id the API rejects (#4940)
- **Claude**: keep adaptive thinking for Haiku 5.5 and downgrade to `enabled/10000` only below major version 5 (#5183)
- **Thinking**: keep `reasoning_effort: max` for GPT-5.6 / GPT-6 served through OpenAI Compatible nodes instead of clamping it to `xhigh` (#5186)
- **Codex Image**: drive the `image_generation` tool call from `gpt-6-sol` instead of the legacy `gpt-5.6-terra` host, and add `cx/gpt-6-sol-image`; drop the `gpt-5.6-{sol,terra,luna}-image` aliases they supersede
- **Capabilities**: match `*gpt-6*image*` before the generic `gpt-6` family pattern so `gpt-6-sol-image` resolves as an image model instead of inheriting the chat caps (vision/reasoning/1.05M window) and losing `imageOutput`

# v0.5.109 (2026-10-23)

## Features
- **Combos**: add Smart Router (System One) evaluation with adaptive session stickiness (Smart Switch, Strict Lock, Per-Turn) to retain prompt cache; introduce SmartPolicyModal and System One router picker in dashboard (#4975)
- **Combos**: add search box for combo list with case-insensitive filtering by name and model IDs, filtered count, clear action, and selective bulk actions (#9b4ea9e)
- **Image & MITM**: support reference image inputs (base64 and data URIs) for Gemini and Antigravity image generation; ensure MITM directory is auto-created on startup (#4981)
- **Web Providers**: add web provider executors (`deepseek-web`, `gemini-web`, `muse-web`, `chatgpt-web`, `uc-web`, `veoaifree-web`), shared browser pool (`browserPool`), TLS impersonation via `wreq-js` for `grok-web`, lazy runtime installer for Playwright/wreq-js, and browser session cookie capture (#38a0c44)
- **Providers**: add SenseNova provider support (`sensenova-6.8-flash-lite`, U1.5 image models) with image configuration options and connection validation (#5079)
- **Ollama**: support System One decision models (`clef`, `clef-flash`) with host path normalization (#4731)
- **RTK**: support user-authored custom system prompt injected across OpenAI, Responses, Claude, Gemini, and Kiro request shapes (#8a84204)
- **STT**: add Codex OAuth transcription provider (`cx/transcribe`), reusing existing Codex OAuth chat connections with 24 kHz PCM16 WAV conversion and bounded private temp files (#5074)

## Fixes
- **CodeBuddy**: send the plugin's request/conversation id headers (`X-Request-ID`, `X-Conversation-ID`, `X-Conversation-Request-ID`, `X-Conversation-Message-ID`) on CN and intl chat requests — without them the gateway's channel check rejects every call with `400 / 11128 "request illegal"`
- **CodeBuddy**: align the `#5024` backoff tests with the current request-scoped contract — `checkFallbackError` reports `requestScoped: true` for unclassified 4xx, and a combo now advances past a malformed CodeBuddy body instead of stopping on the first member
- **Combos**: advance past request-scoped 4xx rejections (validation, unsupported parameter, context overflow) instead of terminating combo (#5057)
- **Combos**: fall through to next member when streaming response returns HTTP 200 but produces zero content frames (#ca7b540)
- **Combos**: try next model when provider returns HTTP 400 for insufficient credits or balance too low (#4713)
- **Antigravity**: dynamically resolve unadorned models to tiered variants from client `reasoning_effort` (#82aeb90)
- **Antigravity**: update User-Agent to `hub/2.24.0` resolving HTTP 404 on Gemini 4 Argon; add `gemini-4-argon-medium` and `gemini-4-argon-low` tiers, including them in quota tracking (#4816)
- **OpenCode**: send `reasoning_effort` instead of `thinking` object for `glm-5.3-flash-free` to prevent upstream 400 rejection (#32c5f30)
- **OpenCode Free**: honor `low|high|max` reasoning efforts for `oc/deepseek-v4.1-flash-free` instead of collapsing `low` to `high` (#313559f)
- **OpenCode Free**: full reasoning support for `oc/mimo-v2.6-flash-free` across plain OpenAI `reasoning_effort` enum and SSE aggregation / translators (#b833128)
- **Transports**: allow transports to declare thinking format; nest `reasoning:{effort,summary}` for OpenCode Go and Muse on `/responses` routes (#3014)
- **Streaming**: synthesize missing `id` on streamed tool-call fragments so strict OpenAI clients do not abort (#4992)
- **Streaming**: restore original caller tool names on OpenAI passthrough path when renamed by OpenCode fingerprinting (#4986, #4994)
- **DB**: strip NUL bytes from bound strings across all SQLite drivers to prevent write errors or truncation on raw binary values (#5055, #4917)
- **Usage**: support `/api/balance` for Ollama Cloud quota tracking (session 5h, weekly 7d resets, allowance/credits) (#5026)
- **CommandCode**: resolve short plan IDs (`go`, `individual-go-v1`) with 10-credit cap, colored percentages, and dedicated `/alpha/whoami` connection probe (#4a76b8d)
- **CodeBuddy**: back off and advance combo on international connection errors (HTTP 400 "request illegal" / "conversation id missing") (#5024)
- **Codex**: skip ChatGPT Free accounts for image generation and use Go-compatible `gpt-5.6-terra` main model (#b08f12d)
- **Qoder**: treat 10605 queue capacity signals as transient rather than billing blocks; add static model config for Sonus/Cantus; restore `PROVIDER_CAPABILITIES` table (#2720cd2)
- **Capabilities**: advertise 500k context window for Grok 4.7 matching upstream limit (#b065531)
- **GitHub**: refresh Copilot fallback model catalog with current models and set default fallback to `gpt-5-mini` (#dbdbb64)
- **OpenAI**: strip and rename `max_tokens` to `max_completion_tokens` to prevent 400 rejections on modern models (#7c42d8f)
- **Kiro**: normalize Anthropic model IDs and snapshot dates to Kiro-accepted upstream aliases; fix MiniMax casing to `minimax-m2.5` (#3ce2b82)
- **Headroom**: compress native Gemini, Antigravity, and Responses tool output text (#4070)
- **Headroom**: support native CommandCode requests stored under `params.messages` (#4552)
- **Security**: bump `undici` to 7.30.1 and bind Headroom port to `127.0.0.1` in docker-compose.yml (#08ef047)
- **Docker**: pin `node:22.23.4-alpine` and `.nvmrc` to address October 2026 security CVEs (CVE-2026-111497) (#32a064e)
- **Dependencies**: upgrade Monaco editor to 0.57.0 (DOMPurify 3.4.15) and pin CDN loader copy (#5883110)
- **Dashboard**: clarify API Key Created modal guidance that keys can be viewed or copied later from the list (#a3ca2f9)
- **Media Providers**: keep connection card for OAuth providers with API-key media lanes (#00dd3df)
- **Search**: reset regex state between model matches in search filters (#5853a88)
- **Pi Settings**: declare `existingProvider` before use in POST handler to prevent ReferenceError 500 (#342ecb0)
- **Tests**: triage master test suite (GLM-5.2 effort, gpt-6.1-sol codex capabilities, image SSRF mocks, refresh known-fails) (#b6a9ca4)

# Unreleased

## Fixes
- **Nous**: drop retired session-key minting endpoint (`/api/oauth/agent-key`) from token refresh and OAuth exchange; mirror current Hermes Agent (`hermes-cli`) by using the refreshed access token directly as the invoke credential with `inference:invoke` scope
- **CodeBuddy**: resolve 11128 channel verification errors on `codebuddy-cn` and `codebuddy-intl` by providing CodeBuddy CLI / Stainless SDK headers and sanitizing external client identity markers

# v0.5.104 (2026-10-15)

## Features
- **Gemini**: add Gemini 4 Argon (`gemini`/`vertex`, plus a `high` tier on Antigravity) — non-dismissible gemini-level thinking, 1M context, Vertex defaults to `global` location
- **Usage**: Cursor IDE quota via DashboardService (spend + request buckets) (#4689)
- **Cursor**: resolve Auto (Server Picks) to the account's default agent model (#4692)
- **Quota**: anchored auto-ping schedule at fixed local times with timezone/DST support and schedule modal (#4848); unify mode selection into a 3-way toggle, default timezone to local, bring schedule config to the quota page
- **Providers**: add Nous Research OAuth + free-tier provider
- **UI**: model picker regex/negation search, Select/Deselect All, provider filtering, and per-provider wildcards

## Fixes
- **Streaming**: fill a missing `id` on streamed tool-call fragments so strict OpenAI-compatible clients stop aborting the turn with "Expected 'id' to be a string" (#4992)
- **OpenCode**: restore the caller's tool name on the openai→openai passthrough path, so a fingerprint-renamed tool (`read` → `read_client`) no longer reaches the client as a tool it never declared (#4986, #4994)
- **Nous**: add missing attribution tags to API-key requests through compatible Chat Completions connections, preserving caller tags and identities (#4745)
- **Cursor**: recover long sessions from empty AgentService turns (#4690); hold strictProxy on the AgentService h2 path (#4696)
- **OpenCode**: encode inverted timestamp in translated session IDs so non-OpenCode clients pass Zen free-tier checks (#4780); inject `reasoning_content` placeholder for Zen multi-turn chats (#4805); move free tier to `/inference/v1` with the v2 client fingerprint (#4842)
- **OpenCode Zen**: use attested free-tier identity for `-free` models on keyed lane (#4784)
- **OpenCode Go**: route `claude-haiku-5-5` to `/messages` with adaptive thinking (#4727); drop `response_format` for the deepseek family (relay rejects with a bare 400)
- **Capabilities**: add missing OpenCode Free reasoning entries (space-bunny & co) so `reasoning_effort` stops being silently stripped; advertise PDF input for current Claude models (#4761)
- **Combos**: fallback when a model returns HTTP 200 with zero usable content (#4750)
- **Qoder**: surface add-on (free-credit promo) quota in the quota tracker (#4758)
- **Translator**: return Claude messages for forced SSE JSON responses (#4789)
- **Vertex**: honor API-key project/location for Gemini 4 Argon (#4821)
- **GitHub**: route Copilot embeddings to `api.githubcopilot.com` (#4793)
- **Codex**: drop retired gpt-5.5 from registry, image, and auto-ping; CLI preset default to `gpt-6.1-sol`
- **Gemini**: drop sampling params and order functionResponse-last for Gemini 4 (#4802)
- **Models**: expose no-auth free providers in `/v1/models`; prune custom models on node deletion
- **Usage**: token fallback for `input_tokens` rows in 24h/today stats; stable key masking
- **Dashboard**: unclip proxy dropdown and tooltips via body portal

# v0.5.99 (2026-10-08)

## Features
- **Antigravity**: refresh model catalog with Gemini 3.8 Flash (High/Medium/Low), Gemini 3.6 Flash, and Gemini 3.1 Pro High; remove deprecated 3.5/3-flash models; update MITM default to `gemini-3.8-flash-medium`
- **Antigravity**: add Claude Sonnet 5.5 and Opus 5.5 support with reasoning effort variants, pricing, and family quota routing
- **Bedrock**: add Amazon Bedrock (`bedrock` and `bedrock-xai`) provider with static keys, AWS SSO profiles, native SigV4 signer, and shared EventStream decoder (#4157)
- **Hermes**: per-profile configuration across API, Dashboard card, and CLI menu with bulk apply, scoped reset, and auxiliary roles (#4660)
- **Hermes**: audio transcription via 9router — an "Audio STT" toggle in the card points the profile's `stt.openai.base_url` at `/v1/audio/transcriptions` with an STT-kind model picker (#4763)
- **API Keys**: per-API-key access control — restrict keys to allowed combos and models via interactive modal
- **ElevenLabs**: add Scribe speech-to-text support (#4537)
- **Proxy Pools**: add Netlify serverless relay proxy pool with digest-deploy API and dashboard management modal
- **Providers**: add MiniMax Code (`mcode`) credits provider
- **System One**: support Cloudflare AI `clef-flash` endpoint
- **Codebuddy CN**: sync catalog with 2026-09-30 server config
- **Dashboard**: open 9Remote sidebar item directly to website

## Fixes
- Avoid Headroom compression warnings caused by large unchanged tool schemas (#4809).
- **Dashboard**: fix mobile layouts for API Keys card (alignment, code wrap), header breadcrumbs (overflow collision), model chips (full width, break-all), and Claude CLI settings
- **Gemini**: do not treat properties map as schema node when tool parameter is named `properties` (#4620); rename `$ref` keys in `functionResponse` payloads
- **Translator**: uniquify duplicate `tool_call_ids` for Gemini (#4532)
- **Capabilities**: mark GLM-5.3 as unable to disable thinking (#4656); correct GLM-5.2/5.3 context window to 1M (#4544)
- **Combos**: show compatible node models in picker without an active connection (#4659)
- **CLI**: take `connect` models from server; add `show`, `--save`, Pi and Oh My Pi; store full model IDs in TUI combos
- **Kimi**: route Responses clients to Kimi Code `/responses` endpoint
- **Cursor**: forward reasoning effort to AgentService Run; reject empty turns without successful stop
- **Codex**: preserve explicit tool strict flags; track exact image token usage
- **Ollama**: report `prompt_eval_cached_count` as cached tokens in usage tracking
- **Muse**: route Responses-only models to declared transport and nest reasoning effort
- **TTS**: accept server model and voice in self-hosted example

# v0.5.95 (2026-10-01)

## Features
- **Hermes**: sync the auxiliary role picker with Hermes 0.21.5 (`hermes_cli/config_defaults.py`) — add TTS Audio Tags, Triage Specifier, Kanban Decomposer, Profile Describer, Review and Goal Judge; drop Web Extract, which stopped calling an LLM
- **CLI**: Hermes profile selection in the settings menu — per-profile status header, Quick Setup and Reset scoped to the picked profile, plus "Apply to All Profiles"
- **Dashboard**: per-profile Hermes config — profile selector with status dots and run command, Apply/Reset scoped to the selected profile, per-profile Manual Config paths, and an "Apply to All Profiles" action
- **Hermes**: profile-aware settings API — target a profile with `?profile=`/body, list them via `GET /api/cli-tools/hermes-profiles`, and apply endpoint + API key to every profile in one call (`applyToAll`)
- **Providers**: add Meta Muse provider with OAuth login and model catalog; add v1m System One provider
- **GLM**: add Z.ai OAuth login to GLM Coding (dual-auth)
- **Codex**: add GPT-6.1 Sol; expose 1M context variants for GPT-6 and GPT-5.6; add gpt-daybreak/reserve models and route bare `gpt-5.x`/`gpt-6.x` slugs to codex
- **Claude**: add Claude Sonnet 5.5 (plus `claude-opus-5.5` models in the Kiro registry)
- **CLI**: add `connect` command for remote 9Router servers
- **Providers**: per-provider custom header overrides from the registry
- **Agnes**: seed the 2.5/3.0 model ids in the registry
- **Usage**: sync `?provider=` URL param with provider filter for bookmarkable deep links (#4395)
- **Dashboard**: drop NEW badges in sidebar, mark 9Remote as HOT

## Fixes
- **Hermes**: stop breaking the config write when an earlier save left the `model: ""` sentinel behind (duplicate-key handling in `config.yaml`)
- **Claude**: preserve intentional prefill from non-messages[] source formats; keep a trailing user turn so cleanup never yields assistant prefill
- **Claude**: cache a tool loop's final tool results with the 4th breakpoint
- **Claude**: resolve Sonnet 5.x to adaptive thinking so no forged thinking placeholders are sent; inject unsigned thinking placeholders for opencode-go DeepSeek `/messages` (#4436)
- **Thinking**: add `xhigh` to claude-adaptive thinking levels
- **Claude**: keep a user turn whose only block is `container_upload`
- **Capabilities**: publish real GPT-6/GPT-5.4+ context windows and combo token limits
- **Responses**: wait for real usage before emitting `response.completed`, bounded by a 3s watchdog
- **Codex**: stop refresh-token reuse that logs accounts out on auto-ping; preserve hosted web search on GPT-6 Sol/Luna; remove ghost models
- **Grok CLI**: send Grok CLI 1.0.44 so proxy stops returning HTTP 426
- **Proxy**: auto-fallback to insecure TLS on self-signed cert errors; hold strictProxy when no proxy resolves
- **Translator**: strip `errorMessage` and other non-standard schema keywords from Gemini tool schemas; dedupe same-name tools for DeepSeek models (#3333)
- **Codebuddy**: parse the 6004 rate limit error and extract `resetsAtMs`; forward `recurring` for codebuddy-intl quota packs (#4422)
- **CLI Tools**: replace `sk_9router` placeholder with first active dashboard API key
- **Dashboard**: exclude hidden providers from usage stats provider list
- **Capabilities**: add deepseek-v4-1-flash vision alias; add zed to live catalog providers
