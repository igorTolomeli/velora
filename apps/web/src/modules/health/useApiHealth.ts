import { useCallback, useEffect, useState } from 'react';
import { fetchHealth } from './health.api';
import type { HealthReport } from './health.types';

export type ApiHealthState =
  | { status: 'loading' }
  | { status: 'success'; report: HealthReport; checkedAt: Date }
  | { status: 'error'; message: string; checkedAt: Date };

export function useApiHealth() {
  const [state, setState] = useState<ApiHealthState>({ status: 'loading' });
  const [requestId, setRequestId] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchHealth(controller.signal)
      .then((report) => setState({ status: 'success', report, checkedAt: new Date() }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message = error instanceof Error ? error.message : 'Unknown error';
        setState({ status: 'error', message, checkedAt: new Date() });
      });

    return () => controller.abort();
  }, [requestId]);

  const refresh = useCallback(() => {
    setState({ status: 'loading' });
    setRequestId((id) => id + 1);
  }, []);

  return { state, refresh };
}
