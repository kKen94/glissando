import type { OpenSource } from './discovery.model';

/** A request to an open service that failed or did not answer in time. */
export class OpenSourceError extends Error {
  constructor(readonly source: OpenSource) {
    super(`${source} did not answer`);
  }
}
