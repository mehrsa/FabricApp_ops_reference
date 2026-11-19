import { useCallback, useEffect, useState } from 'react';

export function useResource<T>(load: () => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    data?: T; error?: string; load: typeof load; revision: number;
  }>();
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(load).then(
      data => { if (active) setState({ data, load, revision }); },
      error => { if (active) setState({ load, revision, error: error instanceof Error ? error.message : 'The request failed.' }); },
    );
    return () => { active = false; };
  }, [load, revision]);
  const current = state?.load === load && state.revision === revision;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined, loading: !current, refresh };
}
