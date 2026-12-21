// Copies the lite single-threaded Stockfish build and its license into public/engine/.
import { copyFileSync, mkdirSync } from 'fs';

mkdirSync('public/engine', { recursive: true });
for (const file of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  copyFileSync(`node_modules/stockfish/${file}`, `public/engine/${file.split('/').pop()}`);
}
