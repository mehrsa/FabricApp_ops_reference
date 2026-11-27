import { useCallback, useEffect, useState } from 'react';
import { recordAppSignal } from '@/lib/telemetry';

export function useResource<T>(load: () => Promise<T>, operation?: string) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    data?: T; error?: string; load: typeof load; revision: number;
  }>();
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    const started = performance.now();
    Promise.resolve().then(load).then(
      data => {
        if (operation) recordAppSignal(operation, true, performance.now() - started);
        if (active) setState({ data, load, revision });
      },
      error => {
        if (operation) recordAppSignal(operation, false, performance.now() - started);
        if (active) setState({ load, revision, error: error instanceof Error ? error.message : 'The request failed.' });
      },
    );
    return () => { active = false; };
  }, [load, revision, operation]);
  const current = state?.load === load && state.revision === revision;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined, loading: !current, refresh };
}
