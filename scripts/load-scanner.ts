/** The scanner for tests: in Node the .wasm file is read from disk. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadScanner } from '../src/qr/scan';

const file = readFileSync(createRequire(import.meta.url).resolve('zxing-wasm/reader/zxing_reader.wasm'));
await loadScanner(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
