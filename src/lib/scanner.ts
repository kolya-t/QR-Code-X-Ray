import { useSyncExternalStore } from 'react';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { loadScanner } from '../qr/scan';

type State = 'loading' | 'ready' | 'failed';
let state: State = 'loading';
const listeners = new Set<() => void>();

/** В однофайловой сборке (tools/inline.py) сканер лежит прямо в странице, в обычной — рядом файлом. */
async function fetchWasm(): Promise<ArrayBuffer> {
  const inline = document.getElementById('zxing-wasm')?.textContent;
  if (inline) return Uint8Array.from(atob(inline.trim()), (c) => c.charCodeAt(0)).buffer;
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Сканер не загрузился: ${response.status}`);
  return response.arrayBuffer();
}

fetchWasm()
  .then(loadScanner)
  .then(() => 'ready' as const)
  .catch((error: unknown) => {
    console.error(error);
    return 'failed' as const;
  })
  .then((next) => {
    state = next;
    listeners.forEach((f) => f());
  });

/** Пока сканер не загружен, вердикта нет: «не читается» было бы неправдой. */
export const useScanner = (): State =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state,
  );
