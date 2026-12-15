import type { DiscoveryPart, OpenSource } from './discovery.model';

/** The service a search for new songs is waiting for: when time runs out, that service is named as late. */
export interface DiscoveryStage {
  source: OpenSource;
}

/** What one artist or radio brings, while it is being found: the service it waits for, and the part when it ends. */
export interface DiscoveryTask {
  readonly stage: DiscoveryStage;
  readonly found: Promise<DiscoveryPart>;
}
