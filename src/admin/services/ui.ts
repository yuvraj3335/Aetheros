import type { CapabilityCatalog } from '../../ui/capabilities.js';
import { getCapabilityCatalog } from '../../ui/capabilities.js';
import { buildJsonWeakEtag } from '../http-cache.js';

export interface CachedAdminDocument<TBody> {
  body: TBody;
  etag: string;
}

export interface UiService {
  getCapabilities(): CapabilityCatalog;
  getCapabilitiesDocument(): CachedAdminDocument<CapabilityCatalog>;
}

export function createUiService(): UiService {
  let cachedCapabilities: CachedAdminDocument<CapabilityCatalog> | undefined;

  function getCapabilitiesDocument(): CachedAdminDocument<CapabilityCatalog> {
    if (!cachedCapabilities) {
      const body = getCapabilityCatalog();
      cachedCapabilities = {
        body,
        etag: buildJsonWeakEtag(body),
      };
    }

    return cachedCapabilities;
  }

  return {
    getCapabilities(): CapabilityCatalog {
      return getCapabilitiesDocument().body;
    },

    getCapabilitiesDocument(): CachedAdminDocument<CapabilityCatalog> {
      return getCapabilitiesDocument();
    },
  };
}
