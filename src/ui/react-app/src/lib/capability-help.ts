import type { To } from 'react-router-dom';
import type { CapabilitiesResponse } from '../types/api.js';

export interface CapabilityHelpDescriptor {
  category: CapabilitiesResponse['categories'][number];
  capability: CapabilitiesResponse['categories'][number]['capabilities'][number];
}

export function findCapabilityHelp(
  catalog: CapabilitiesResponse | null | undefined,
  capabilityId: string | undefined,
): CapabilityHelpDescriptor | null {
  if (!catalog || !capabilityId) {
    return null;
  }

  const categories = Array.isArray(catalog.categories) ? catalog.categories : [];
  for (const category of categories) {
    const capabilities = Array.isArray(category.capabilities) ? category.capabilities : [];
    const capability = capabilities.find((entry) => entry.id === capabilityId);
    if (capability) {
      return {
        category,
        capability,
      };
    }
  }

  return null;
}

export function getCapabilityAnchorId(capabilityId: string): string {
  return `capability-${capabilityId}`;
}

export function getCategoryAnchorId(categoryId: string): string {
  return `category-${categoryId}`;
}

export function buildCapabilityLearnMoreTo(capabilityId: string): To {
  return {
    pathname: '/capabilities',
    hash: `#${getCapabilityAnchorId(capabilityId)}`,
  };
}
