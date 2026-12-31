// Writes public/licenses.txt, the license notice of every library that is part of the built site,
// and copies the license of BodurFish itself to public/LICENSE.txt.
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Never in the built site: types only. Stockfish has its own file next to the engine.
const isLeftOut = name => name.startsWith('@types/') || name === 'undici-types' || name === 'stockfish';

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
const ISC = `Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.`;
// The .wasm file of ONNX Runtime has other libraries inside, and the package does not name them. This is
// ThirdPartyNotices.txt of https://github.com/microsoft/onnxruntime at the tag of the version in the file name:
// after an update of onnxruntime-web, download the new one.
const ortNotices = () => readFileSync(`scripts/notices/onnxruntime-${readPackage('onnxruntime-web').version}.txt`, 'utf8');

const readPackage = name => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));

// Packages that name their license but come without its text.
const ORT = `MIT License\n\nCopyright (c) Microsoft Corporation\n\n${MIT}`;
const TEXTS = {
  'onnxruntime-web': `${ORT}\n\n${ortNotices()}`,
  'onnxruntime-common': ORT,
  'guid-typescript': `ISC License\n\nCopyright (c) nicolas\n\n${ISC}`,
};

function withDependencies(names, found = new Set()) {
  for (const name of names) {
    if (found.has(name) || isLeftOut(name)) continue;
    found.add(name);
    withDependencies(Object.keys(readPackage(name).dependencies ?? {}), found);
  }
  return [...found].sort();
}

function notice(name) {
  const { version, license } = readPackage(name);
  const file = readdirSync(`node_modules/${name}`).find(f => /^(licen[sc]e|copying)/i.test(f));
  const text = file ? readFileSync(`node_modules/${name}/${file}`, 'utf8') : TEXTS[name];
  if (!text) throw new Error(`${name} has no license text: add it to scripts/copy-licenses.mjs`);
  return `${name} ${version} (${license})\n\n${text.trim()}`;
}

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
const line = `\n\n${'='.repeat(78)}\n\n`;
writeFileSync('public/licenses.txt',
  ['The libraries in BodurFish and their license notices.', ...withDependencies(Object.keys(dependencies)).map(notice)].join(line) + '\n');
copyFileSync('LICENSE', 'public/LICENSE.txt');
