// Downloads the Maia-3 5M model (AGPL-3.0) into public/maia/ and copies the ONNX Runtime wasm files it needs next to it.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const MAIA_URL = 'https://huggingface.co/bqrio/maia3-onnx/resolve/923df9a2e9396b54a09b168bb858ebbd5e5b76bc/maia3-5m.fp16.onnx';
const MAIA_SHA256 = 'ca22fc3031975932e693f9758149302efc177749165443ed52de828add8864fa';
const DIR = 'public/maia';
const MODEL = `${DIR}/maia3-5m.fp16.onnx`;
const ORT_DIST = 'node_modules/onnxruntime-web/dist';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function fetchModel() {
  if (existsSync(MODEL) && sha256(readFileSync(MODEL)) === MAIA_SHA256) return;
  const response = await fetch(MAIA_URL);
  if (!response.ok) throw new Error(`Maia-3 download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const actual = sha256(bytes);
  if (actual !== MAIA_SHA256) throw new Error(`Maia-3 model SHA-256 is ${actual}, expected ${MAIA_SHA256}`);
  writeFileSync(`${MODEL}.part`, bytes);
  renameSync(`${MODEL}.part`, MODEL);
}

// The only ONNX Runtime files the browser fetches with the wasm backend and one thread
// (checked in Chromium, Firefox and WebKit); the jsep, jspi and asyncify builds are never loaded.
const ORT_FILES = ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

function copyRuntime() {
  for (const file of ORT_FILES) copyFileSync(`${ORT_DIST}/${file}`, `${DIR}/${file}`);
}

mkdirSync(DIR, { recursive: true });
await fetchModel();
copyRuntime();
