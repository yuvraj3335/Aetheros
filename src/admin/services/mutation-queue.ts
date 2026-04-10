export interface MutationQueue {
  enqueue<T>(operation: () => Promise<T> | T): Promise<T>;
}

export function createMutationQueue(): MutationQueue {
  let tail: Promise<void> = Promise.resolve();

  return {
    enqueue<T>(operation: () => Promise<T> | T): Promise<T> {
      const run = () => Promise.resolve().then(operation);
      const result = tail.then(run, run);
      tail = result.then(() => undefined, () => undefined);
      return result;
    },
  };
}
