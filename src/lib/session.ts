import { useState } from 'react';

/** Состояние на время вкладки: перезагрузка страницы не стирает введённый текст и выбор. */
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
      /* хранилище недоступно: работаем без него */
    }
  };
  return [value, update] as const;
}
