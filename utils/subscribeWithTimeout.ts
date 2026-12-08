export function subscribeWithTimeout<T>(
  subscribe: (onValue: (value: T) => void, onError: (error: Error) => void) => () => void,
  onValue: (value: T) => void,
  onError: (error: Error) => void,
  timeoutMessage: string,
  timeoutMs: number
): () => void {
  let active = true;
  let unsubscribe: (() => void) | undefined;
  const timer = setTimeout(() => {
    if (!active) return;
    active = false;
    unsubscribe?.();
    onError(new Error(timeoutMessage));
  }, timeoutMs);

  try {
    unsubscribe = subscribe(
      (value) => {
        if (!active) return;
        clearTimeout(timer);
        onValue(value);
      },
      (error) => {
        if (!active) return;
        active = false;
        clearTimeout(timer);
        unsubscribe?.();
        onError(error);
      }
    );
  } catch (error) {
    active = false;
    clearTimeout(timer);
    throw error;
  }
  if (!active) unsubscribe();

  return () => {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    unsubscribe?.();
  };
}
