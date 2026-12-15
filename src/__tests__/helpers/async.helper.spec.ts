import { describe, expect, it } from 'vitest';

import { mapLimited } from '@helpers';

/** A task the test ends by hand: it records when it starts, and waits for the test to end it. */
const gated = (): {
  task: (item: number) => Promise<number>;
  started: number[];
  finish: (item: number, failure?: Error) => void;
} => {
  const started: number[] = [];
  const ends = new Map<number, { resolve: (value: number) => void; reject: (error: Error) => void }>();
  return {
    started,
    task: (item: number): Promise<number> =>
      new Promise((resolve, reject) => {
        started.push(item);
        ends.set(item, { resolve, reject });
      }),
    finish: (item: number, failure?: Error): void => {
      const end = ends.get(item);
      if (failure) {
        end?.reject(failure);
      } else {
        end?.resolve(item * 10);
      }
    },
  };
};

/** Lets the promises that are ready go on. */
const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

describe('Given tasks run a few at a time', () => {
  it('Then no more than the limit run at once, and the results keep the order of the items', async () => {
    expect.assertions(3);

    const { task, started, finish } = gated();
    const run = mapLimited([1, 2, 3, 4, 5], 2, task);
    await settle();
    expect(started).toEqual([1, 2]);

    finish(2);
    await settle();
    expect(started).toEqual([1, 2, 3]);
    finish(1);
    finish(3);
    await settle();
    finish(4);
    finish(5);

    await expect(run).resolves.toEqual([10, 20, 30, 40, 50]);
  });

  it('Then the first failure stops the tasks not started yet, and is thrown once the running ones end', async () => {
    expect.assertions(4);

    const { task, started, finish } = gated();
    const run = mapLimited([1, 2, 3, 4], 2, task);
    let ended = false;
    run
      .catch(() => undefined)
      .finally(() => {
        ended = true;
      });
    await settle();
    finish(1, new Error('first'));
    await settle();
    expect(started).toEqual([1, 2]);
    expect(ended).toBe(false);

    finish(2, new Error('second'));
    await expect(run).rejects.toThrow('first');
    expect(started).toEqual([1, 2]);
  });

  it('Then no items give no results, and a limit below one still runs them one at a time', async () => {
    expect.assertions(2);

    await expect(mapLimited([], 3, () => Promise.resolve(1))).resolves.toEqual([]);
    await expect(mapLimited([1, 2], 0, item => Promise.resolve(item + 1))).resolves.toEqual([2, 3]);
  });
});
