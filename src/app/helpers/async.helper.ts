/**
 * Runs a task for each item, a few at a time, and keeps the results in the order of the items. The first task that
 * fails stops the ones not started yet; its failure is thrown once the tasks already running end.
 *
 * @param items The items.
 * @param limit How many tasks run at once; at least one.
 * @param task What to do with an item.
 * @returns The results, one for each item, in their order.
 */
export const mapLimited = async <T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = [];
  const queue = items.map((item, index) => ({ item, index }));
  let failure: { readonly error: unknown } | undefined;
  const worker = async (): Promise<void> => {
    for (let job = queue.shift(); job && !failure; job = queue.shift()) {
      try {
        results[job.index] = await task(job.item);
      } catch (error) {
        failure ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  if (failure) {
    throw failure.error;
  }
  return results;
};
