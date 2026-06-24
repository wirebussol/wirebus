/** Serial execution queue keyed by a string (one app's inbox). */
type Task<T> = () => Promise<T>;

const chains = new Map<string, Promise<unknown>>();

export function runSerial<T>(key: string, task: Task<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(() => task());
  chains.set(key, next);
  next.finally(() => {
    if (chains.get(key) === next) chains.delete(key);
  }).catch(() => undefined);
  return next;
}
