import type { operations } from '../../../../generated/admin-api.js';

type HealthResponse = operations['getHealth']['responses']['200']['content']['application/json'];
type CapabilitiesResponse = operations['getCapabilities']['responses']['200']['content']['application/json'];

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, {
    headers: {
      accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Request to ${path} failed with status ${response.status}`);
  }

  return await response.json() as T;
}

export async function getHealth(): Promise<HealthResponse> {
  return await fetchJson<HealthResponse>('/health');
}

export async function getCapabilities(): Promise<CapabilitiesResponse> {
  return await fetchJson<CapabilitiesResponse>('/capabilities');
}
