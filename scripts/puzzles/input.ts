import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { createZstdDecompress, zstdDecompressSync } from 'node:zlib';

async function* textChunks(path: string, prefix: boolean): AsyncGenerator<Buffer> {
  if (!path.endsWith('.zst')) {
    yield* createReadStream(path);
    return;
  }

  // Lichess uses pzstd. Each independent frame has a 12-byte size prefix.
  const file = await open(path, 'r');
  try {
    const header = Buffer.alloc(12);
    let offset = 0;
    while (true) {
      const { bytesRead } = await file.read(header, 0, header.length, offset);
      if (bytesRead === 0) return;
      const magic = header.readUInt32LE();
      if (offset === 0 && magic === 0xfd2fb528) break;
      if (bytesRead !== header.length) {
        if (prefix) return;
        throw new Error('Truncated pzstd header in ' + path);
      }
      if (magic < 0x184d2a50 || magic > 0x184d2a5f || header.readUInt32LE(4) !== 4) {
        throw new Error('Invalid pzstd frame in ' + path);
      }
      const frameSize = header.readUInt32LE(8);
      if (!frameSize || frameSize > 128 * 1024 * 1024) throw new Error('Invalid pzstd frame size');
      const frame = Buffer.allocUnsafe(frameSize);
      const result = await file.read(frame, 0, frameSize, offset + header.length);
      if (result.bytesRead !== frameSize) {
        if (prefix) return;
        throw new Error('Truncated pzstd frame in ' + path);
      }
      yield zstdDecompressSync(frame);
      offset += header.length + frameSize;
    }
  } finally {
    await file.close();
  }

  const input = createReadStream(path);
  const decoded = createZstdDecompress();
  input.on('error', error => decoded.destroy(error));
  try { yield* input.pipe(decoded); } finally { input.destroy(); decoded.destroy(); }
}

export async function* lines(path: string, prefix = false): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of textChunks(path, prefix)) {
    const parts = (pending + decoder.decode(chunk, { stream: true })).split(/\r?\n/);
    pending = parts.pop() ?? '';
    yield* parts;
  }
  if (!prefix && pending) yield pending + decoder.decode();
}

/** Stream complete PGNs. Quoted tag escapes and braces inside moves cannot split a game. */
export async function* pgnGames(path: string, prefix = false): AsyncGenerator<string> {
  let game: string[] = [];
  let inComment = false;
  let inMoves = false;
  for await (const line of lines(path, prefix)) {
    const isTag = !inComment && /^\[\w+ "/.test(line);
    if (isTag && inMoves) {
      yield game.join('\n').trim();
      game = [];
      inMoves = false;
    }
    if (!isTag && line.trim()) {
      inMoves = true;
      for (const char of line) {
        if (inComment) inComment = char !== '}';
        else if (char === '{') inComment = true;
        else if (char === ';') break;
      }
    }
    game.push(line);
  }
  if (!prefix && inMoves) yield game.join('\n').trim();
}
