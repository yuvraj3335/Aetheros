function hexToUnsignedDecimal(value: string): string {
  return BigInt(`0x${value}`).toString(10);
}

export function toDatadogTraceId(traceId: string | undefined): string | undefined {
  if (!traceId) {
    return undefined;
  }

  const normalized = traceId.toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(normalized) && !/^[0-9a-f]{32}$/.test(normalized)) {
    return undefined;
  }

  const lower64 = normalized.length === 32 ? normalized.slice(-16) : normalized;
  return hexToUnsignedDecimal(lower64);
}

export function toDatadogSpanId(spanId: string | undefined): string | undefined {
  if (!spanId) {
    return undefined;
  }

  const normalized = spanId.toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(normalized)) {
    return undefined;
  }

  return hexToUnsignedDecimal(normalized);
}
