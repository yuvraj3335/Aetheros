import {
  createContext,
  useEffect,
  useContext,
  useMemo,
  useRef,
  useState,
  type JSX,
  type PropsWithChildren,
} from 'react';

export interface EventFilterState {
  channel: string;
  eventType: string;
  level: string;
  method: string;
  path: string;
  search: string;
  statusMin: string;
  statusMax: string;
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  message: string;
}

export interface LiveUpdatesState {
  status: 'live' | 'reconnecting' | 'unsupported';
}

interface OperatorUiUiContextValue {
  sidebarOpen: boolean;
  setSidebarOpen(next: boolean): void;
  eventFilters: EventFilterState;
  setEventFilters(update: Partial<EventFilterState>): void;
  resetEventFilters(): void;
  toasts: ToastMessage[];
  pushToast(message: string, tone?: ToastMessage['tone']): void;
  dismissToast(id: string): void;
  liveUpdates: LiveUpdatesState;
  setLiveUpdatesStatus(status: LiveUpdatesState['status']): void;
}

const DEFAULT_EVENT_FILTERS: EventFilterState = {
  channel: '',
  eventType: '',
  level: '',
  method: '',
  path: '',
  search: '',
  statusMin: '',
  statusMax: '',
};

const OperatorUiUiContext = createContext<OperatorUiUiContextValue | null>(null);

export function OperatorUiStateProvider({ children }: PropsWithChildren): JSX.Element {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [eventFilters, setStoredEventFilters] = useState<EventFilterState>(DEFAULT_EVENT_FILTERS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [liveUpdates, setLiveUpdates] = useState<LiveUpdatesState>({ status: 'live' });
  const toastTimeouts = useRef(new Map<string, ReturnType<typeof globalThis.setTimeout>>());

  useEffect(() => () => {
    for (const timeout of toastTimeouts.current.values()) {
      globalThis.clearTimeout(timeout);
    }
    toastTimeouts.current.clear();
  }, []);

  const value = useMemo<OperatorUiUiContextValue>(() => ({
    sidebarOpen,
    setSidebarOpen,
    eventFilters,
    setEventFilters(update) {
      setStoredEventFilters((current) => ({ ...current, ...update }));
    },
    resetEventFilters() {
      setStoredEventFilters(DEFAULT_EVENT_FILTERS);
    },
    toasts,
    pushToast(message, tone = 'info') {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((current) => [...current, { id, tone, message }]);
      const timeout = globalThis.setTimeout(() => {
        toastTimeouts.current.delete(id);
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 3500);
      toastTimeouts.current.set(id, timeout);
    },
    dismissToast(id) {
      const timeout = toastTimeouts.current.get(id);
      if (timeout !== undefined) {
        globalThis.clearTimeout(timeout);
        toastTimeouts.current.delete(id);
      }
      setToasts((current) => current.filter((toast) => toast.id !== id));
    },
    liveUpdates,
    setLiveUpdatesStatus(status) {
      setLiveUpdates((current) => (current.status === status ? current : { status }));
    },
  }), [eventFilters, liveUpdates, sidebarOpen, toasts]);

  return (
    <OperatorUiUiContext.Provider value={value}>
      {children}
    </OperatorUiUiContext.Provider>
  );
}

export function useOperatorUiState(): OperatorUiUiContextValue {
  const context = useContext(OperatorUiUiContext);
  if (!context) {
    throw new Error('useOperatorUiState must be used inside OperatorUiStateProvider');
  }

  return context;
}
