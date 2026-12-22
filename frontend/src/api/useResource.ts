import { useCallback, useEffect, useRef, useState } from 'react';

export interface Resource<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  /** True while the current load has taken longer than `slowAfterMs` (e.g. a server cold start). */
  slow: boolean;
  reload: () => void;
}

/**
 * Load data on mount, when `deps` change, and on `reload()`. Results from superseded loads are ignored.
 * `data` keeps the last successful value during a reload and after an error (so lists don't flash empty);
 * check `error` to show a failure. Pass `deps` with a stable length.
 */
export function useResource<T>(load: () => Promise<T>, deps: unknown[] = [], slowAfterMs = 4000): Resource<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [tick, setTick] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setSlow(false);
    setError(undefined);
    const timer = setTimeout(() => id === requestId.current && setSlow(true), slowAfterMs);
    load()
      .then((value) => { if (id === requestId.current) setData(value); })
      .catch((err: unknown) => { if (id === requestId.current) setError(err instanceof Error ? err : new Error(String(err))); })
      .finally(() => {
        clearTimeout(timer);
        if (id === requestId.current) { setLoading(false); setSlow(false); }
      });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, slow, reload };
}
