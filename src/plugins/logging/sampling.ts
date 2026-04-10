import type { LogLevel, RuntimeChannelPolicy, SamplingTier } from './types.js';

function deterministicSample(requestId: string, rate: number): boolean {
  if (rate >= 1) {
    return true;
  }

  if (rate <= 0) {
    return false;
  }

  let hash = 0;
  for (let index = 0; index < requestId.length; index += 1) {
    hash = ((hash << 5) - hash) + requestId.charCodeAt(index);
    hash |= 0;
  }

  const normalized = (Math.abs(hash) % 10000) / 10000;
  return normalized < rate;
}

export function shouldLogResponse(
  policy: RuntimeChannelPolicy,
  statusCode: number,
  durationMs: number,
  requestId: string,
): { shouldLog: boolean; level: LogLevel; slow: boolean; tier: SamplingTier } {
  const isSlow = durationMs >= policy.sampling.slowRequests.thresholdMs;
  const isServerError = statusCode >= 500;
  if (isSlow && isServerError) {
    return {
      shouldLog: deterministicSample(
        requestId,
        Math.max(policy.sampling.slowRequests.rate, policy.sampling.errorRate),
      ),
      level: 'error',
      slow: true,
      tier: 'error',
    };
  }

  if (isSlow && deterministicSample(requestId, policy.sampling.slowRequests.rate)) {
    return {
      shouldLog: true,
      level: policy.sampling.slowRequests.level,
      slow: true,
      tier: 'slow',
    };
  }

  if (isSlow) {
    return {
      shouldLog: false,
      level: policy.sampling.slowRequests.level,
      slow: true,
      tier: 'slow',
    };
  }

  const isErrorStatus = statusCode >= 400;
  if (isErrorStatus) {
    return {
      shouldLog: deterministicSample(requestId, policy.sampling.errorRate),
      level: statusCode >= 500 ? 'error' : 'warn',
      slow: false,
      tier: 'error',
    };
  }

  if (!policy.capture.response.enabled) {
    return { shouldLog: false, level: policy.level, slow: false, tier: 'success' };
  }

  return {
    shouldLog: deterministicSample(requestId, policy.sampling.successRate),
    level: policy.level,
    slow: false,
    tier: 'success',
  };
}
