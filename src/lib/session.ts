import { useState } from 'react';

/** State for the lifetime of a tab: reloading the page keeps the typed text and the choices. */
export function useSessionState<T extends string>(key: string, initial: T, valid: (v: string) => boolean) {
  const [value, set] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(key);
      return saved !== null && valid(saved) ? (saved as T) : initial;
    } catch {
      return initial;
    }
  });
  const update = (next: T) => {
    set(next);
    try {
      sessionStorage.setItem(key, next);
    } catch {
      /* storage is not available: work without it */
    }
  };
  return [value, update] as const;
}
