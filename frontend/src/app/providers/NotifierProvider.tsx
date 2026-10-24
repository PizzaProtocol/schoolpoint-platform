import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, Snackbar } from '@mui/material';

export type NotificationSeverity = 'success' | 'error' | 'warning' | 'info';

interface QueuedNotification {
  id: number;
  message: string;
  severity: NotificationSeverity;
}

interface NotifierContextValue {
  notify: (message: string, severity?: NotificationSeverity) => void;
  notifySuccess: (message: string) => void;
  notifyError: (message: string) => void;
}

const NotifierContext = createContext<NotifierContextValue | undefined>(undefined);

export const NotifierProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [queue, setQueue] = useState<QueuedNotification[]>([]);
  const [current, setCurrent] = useState<QueuedNotification | null>(null);
  const nextIdRef = useRef(0);

  const enqueue = useCallback(
    (message: string, severity: NotificationSeverity) => {
      const id = ++nextIdRef.current;
      setQueue((prev) => [...prev, { id, message, severity }]);
    },
    []
  );

  const notify = useCallback(
    (message: string, severity: NotificationSeverity = 'info') => {
      enqueue(message, severity);
    },
    [enqueue]
  );

  const notifySuccess = useCallback(
    (message: string) => enqueue(message, 'success'),
    [enqueue]
  );

  const notifyError = useCallback(
    (message: string) => enqueue(message, 'error'),
    [enqueue]
  );

  React.useEffect(() => {
    if (current || queue.length === 0) return;
    const [next, ...rest] = queue;
    setCurrent(next);
    setQueue(rest);
  }, [queue, current]);

  const handleClose = useCallback(() => {
    setCurrent(null);
  }, []);

  const value = useMemo<NotifierContextValue>(
    () => ({ notify, notifySuccess, notifyError }),
    [notify, notifySuccess, notifyError]
  );

  return (
    <NotifierContext.Provider value={value}>
      {children}
      <Snackbar
        open={Boolean(current)}
        autoHideDuration={4000}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        key={current?.id ?? 'idle'}
      >
        {current ? (
          <Alert
            severity={current.severity}
            variant="filled"
            onClose={handleClose}
            sx={{ width: '100%' }}
          >
            {current.message}
          </Alert>
        ) : (
          <span />
        )}
      </Snackbar>
    </NotifierContext.Provider>
  );
};

export const useNotifier = (): NotifierContextValue => {
  const ctx = useContext(NotifierContext);
  if (!ctx) {
    throw new Error('useNotifier must be used within a NotifierProvider');
  }
  return ctx;
};

/**
 * Optional notifier — `null` when no `NotifierProvider` is mounted.
 *
 * Leaf features (e.g. the PDF export hook) are rendered outside the
 * application shell as well (isolated tests, previews). They must not fail
 * there: the notification is simply skipped, while the failure itself stays
 * available in the feature's own state.
 */
export const useOptionalNotifier = (): NotifierContextValue | undefined => useContext(NotifierContext);
