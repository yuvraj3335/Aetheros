import type { EventsServiceContext } from '../context.js';
import type {
  EventsAggregateQuery,
  EventsAggregateResponse,
  EventsClearResponse,
  EventsPrivacyPreviewRequest,
  EventsPrivacyPreviewResponse,
  EventsRecentQuery,
  EventsRecentResponse,
  EventsSimulateRequest,
  EventsSimulateResponse,
} from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { AdminServiceError } from './errors.js';
import {
  parseEventsAggregateResponse,
  parseEventsClearResponse,
  parseEventsRecentResponse,
  parseRuntimeObjectResponse,
  toRuntimeControlPayload,
} from './logging-runtime-responses.js';

interface ParsedInspectorPayload {
  payload?: Record<string, unknown>;
  error?: string;
}

export interface EventsService {
  getRecentEvents(query: EventsRecentQuery): Promise<EventsRecentResponse>;
  getAggregateEvents(query: EventsAggregateQuery): Promise<EventsAggregateResponse>;
  clearRecentEvents(): Promise<EventsClearResponse>;
  simulateEvent(body: EventsSimulateRequest): Promise<EventsSimulateResponse>;
  previewPrivacy(body: EventsPrivacyPreviewRequest): Promise<EventsPrivacyPreviewResponse>;
}

export function createEventsService(ctx: EventsServiceContext): EventsService {
  function getLoggingPlugin() {
    const plugin = ctx.logging;
    if (!plugin || !plugin.supportsRuntimeControl()) {
      throw new AdminServiceError(404, 'Logging plugin is not configured');
    }

    return plugin;
  }

  function parseOptionalIntegerParam(
    value: string | undefined,
    name: string,
    options: {
      min?: number;
      max?: number;
      clampMax?: boolean;
    } = {},
  ): { value?: number; error?: string } {
    if (value === undefined || value === '') {
      return {};
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
      return { error: `Query parameter "${name}" must be an integer` };
    }

    if (options.min !== undefined && parsed < options.min) {
      return { error: `Query parameter "${name}" must be at least ${options.min}` };
    }

    if (options.max !== undefined && parsed > options.max) {
      if (options.clampMax) {
        return { value: options.max };
      }

      return { error: `Query parameter "${name}" must be at most ${options.max}` };
    }

    return { value: parsed };
  }

  function buildInspectorPayload(query: EventsRecentQuery | EventsAggregateQuery): ParsedInspectorPayload {
    const payload: Record<string, unknown> = {};
    if (query.channel) payload.channel = query.channel;
    if (query.eventType) payload.eventType = query.eventType;
    if (query.level) payload.level = query.level;
    if (query.method) payload.method = query.method;
    if (query.path) payload.path = query.path;
    if (query.search) payload.search = query.search;

    const statusMin = parseOptionalIntegerParam(query.statusMin, 'statusMin', { min: 0 });
    if (statusMin.error) return { error: statusMin.error };
    if (statusMin.value !== undefined) payload.statusMin = statusMin.value;

    const statusMax = parseOptionalIntegerParam(query.statusMax, 'statusMax', { min: 0 });
    if (statusMax.error) return { error: statusMax.error };
    if (statusMax.value !== undefined) payload.statusMax = statusMax.value;
    if (
      statusMin.value !== undefined
      && statusMax.value !== undefined
      && statusMin.value > statusMax.value
    ) {
      return {
        error: 'Query parameter "statusMin" must be less than or equal to "statusMax"',
      };
    }

    const since = parseOptionalIntegerParam(query.since, 'since', { min: 0 });
    if (since.error) return { error: since.error };
    if (since.value !== undefined) payload.since = since.value;

    return { payload };
  }

  return {
    async getRecentEvents(query: EventsRecentQuery): Promise<EventsRecentResponse> {
      const plugin = getLoggingPlugin();
      const built = buildInspectorPayload(query);
      if (built.error) {
        throw new AdminServiceError(400, built.error);
      }

      const payload = built.payload ?? {};
      const limit = parseOptionalIntegerParam(query.limit, 'limit', { min: 1, max: 1000, clampMax: true });
      if (limit.error) {
        throw new AdminServiceError(400, limit.error);
      }
      if (limit.value !== undefined) {
        payload.limit = limit.value;
      }

      try {
        return parseEventsRecentResponse(await plugin.controlRuntime('inspector-query', payload));
      } catch (error) {
        throw new AdminServiceError(500, `Failed to fetch recent events: ${getErrorMessage(error)}`);
      }
    },

    async getAggregateEvents(query: EventsAggregateQuery): Promise<EventsAggregateResponse> {
      const plugin = getLoggingPlugin();
      const built = buildInspectorPayload(query);
      if (built.error) {
        throw new AdminServiceError(400, built.error);
      }

      const payload = built.payload ?? {};
      const topPaths = parseOptionalIntegerParam(query.topPaths, 'topPaths', { min: 1, max: 20, clampMax: true });
      if (topPaths.error) {
        throw new AdminServiceError(400, topPaths.error);
      }
      if (topPaths.value !== undefined) {
        payload.topPaths = topPaths.value;
      }

      try {
        return parseEventsAggregateResponse(await plugin.controlRuntime('inspector-aggregate', payload));
      } catch (error) {
        throw new AdminServiceError(500, `Failed to aggregate recent events: ${getErrorMessage(error)}`);
      }
    },

    async clearRecentEvents(): Promise<EventsClearResponse> {
      const plugin = getLoggingPlugin();
      try {
        return parseEventsClearResponse(await plugin.controlRuntime('inspector-clear'));
      } catch (error) {
        throw new AdminServiceError(500, `Failed to clear recent events: ${getErrorMessage(error)}`);
      }
    },

    async simulateEvent(body: EventsSimulateRequest): Promise<EventsSimulateResponse> {
      const plugin = getLoggingPlugin();
      try {
        return parseRuntimeObjectResponse(
          await plugin.controlRuntime('inspector-simulate', toRuntimeControlPayload(body)),
          'simulation preview',
        ) as EventsSimulateResponse;
      } catch (error) {
        throw new AdminServiceError(400, `Failed to simulate event: ${getErrorMessage(error)}`);
      }
    },

    async previewPrivacy(body: EventsPrivacyPreviewRequest): Promise<EventsPrivacyPreviewResponse> {
      const plugin = getLoggingPlugin();
      try {
        return parseRuntimeObjectResponse(
          await plugin.controlRuntime('privacy-preview', toRuntimeControlPayload(body)),
          'privacy preview',
        ) as EventsPrivacyPreviewResponse;
      } catch (error) {
        throw new AdminServiceError(400, `Failed to preview privacy policy: ${getErrorMessage(error)}`);
      }
    },
  };
}
