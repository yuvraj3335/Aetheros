export const SUPPORTED_DELIVERY_ACTIONS = ['pause', 'resume', 'flush', 'replay', 'purge', 'test'] as const;

export type DeliveryControlAction = typeof SUPPORTED_DELIVERY_ACTIONS[number];

export interface DeliveryControlOptions {
  destinationId?: string;
  confirmPurge?: boolean;
  confirmAll?: boolean;
}

export interface DeliveryControlResult<RuntimeState> {
  id: string;
  action: DeliveryControlAction;
  ok: boolean;
  changed: boolean;
  message: string;
  runtime: RuntimeState;
}

export interface DeliveryManagerRuntimeState<RuntimeState> {
  supportedActions: DeliveryControlAction[];
  destinations: RuntimeState[];
}

export interface DeliveryManagerControlResponse<RuntimeState> {
  action: DeliveryControlAction;
  destinations: Array<DeliveryControlResult<RuntimeState>>;
}
