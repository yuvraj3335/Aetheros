import type { CapabilityCatalog } from '../../ui/capabilities.js';
import { getCapabilityCatalog } from '../../ui/capabilities.js';
import { buildOperatorUI } from '../../ui/index.js';
import { buildJsonWeakEtag } from '../http-cache.js';

export interface CachedAdminDocument<TBody> {
  body: TBody;
  etag: string;
}

export interface UiService {
  getCapabilities(): CapabilityCatalog;
  getCapabilitiesDocument(): CachedAdminDocument<CapabilityCatalog>;
  getLegacyOperatorUiHtml(): string;
}

export function createUiService(): UiService {
  let cachedLegacyHtml: string | undefined;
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

    getLegacyOperatorUiHtml(): string {
      if (!cachedLegacyHtml) {
        cachedLegacyHtml = buildOperatorUI();
      }

      return cachedLegacyHtml;
    },
  };
}
