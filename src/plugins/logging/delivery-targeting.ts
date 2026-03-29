import type { ResolvedOutputRouting } from './routing.js';

export interface DeliveryEnqueueOptions {
  destinationIds?: string[];
  routingByDestinationId?: Record<string, ResolvedOutputRouting>;
}

export function isDestinationTargeted(
  options: DeliveryEnqueueOptions | undefined,
  destinationId: string,
  ruleOnly: boolean,
): boolean {
  if (options?.destinationIds) {
    return options.destinationIds.includes(destinationId);
  }

  return !ruleOnly;
}
