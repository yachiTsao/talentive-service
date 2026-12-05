// Promise chain lock：同一個行程內的寫入依序執行，避免讀改寫互相覆蓋。
let writeLock: Promise<void> = Promise.resolve();

export function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const result = writeLock.then(() => fn());
  writeLock = result.then(() => undefined, () => undefined);
  return result;
}
