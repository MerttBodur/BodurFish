# Speed

## Maia-3 alone

Measured with the speed page `bench.html`: `npm run build && npx vite preview --host`, then open
`http://<host>:4173/bench.html`. The page loads Maia-3 (5M, fp16) in a worker with ONNX Runtime
(wasm backend, one thread), runs one warm-up, then rates the 33 positions of the Opera game with all
21 levels (one batch of 21 per position).

| Device | Model loaded in | Median per position, 21 levels | Downloaded |
| --- | --- | --- | --- |
| Laptop, Chromium (Playwright) | 1135 ms | 373 ms (slowest 390 ms) | 13.4 MB |
| Laptop, Firefox (Playwright) | 1334 ms | 389 ms (slowest 418 ms) | 13.4 MB |
| Laptop, WebKit (Playwright) | 1144 ms | 371 ms (slowest 427 ms) | 13.4 MB |
| Phone | pending: owner to measure on a phone | pending | pending |

Every run also printed `Matches the original: yes (worst difference 0.001046)`: the first position of
`tests/fixtures/maia-reference.json`, compared with the original Maia-3 (limit 0.01).

Measured on 2026-12-23. The load time is from a local server, so it hardly includes network time.

### What is downloaded

"Downloaded" is the sum of `transferSize` over the page's and the worker's resource entries, so it is
the compressed size: `vite preview` serves gzip. Most static hosts also compress; without compression
the same files are about 25.6 MB.

| File | Size | Gzip |
| --- | --- | --- |
| `maia/maia3-5m.fp16.onnx` | 10.76 MB | 9.53 MB |
| `maia/ort-wasm-simd-threaded.wasm` | 14.85 MB | 3.84 MB |
| `maia/ort-wasm-simd-threaded.mjs` | 0.02 MB | 0.01 MB |

These two ONNX Runtime files are the only ones the browser requests (checked in Chromium, Firefox and
WebKit), so `scripts/fetch-maia.mjs` copies only them. Stockfish is not part of these numbers.

A 40-move game (80 positions) at the laptop median would spend about 30 s in Maia-3 alone.
