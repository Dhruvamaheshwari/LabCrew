import { useCallback, useEffect, useRef, useState } from 'react';
import { get } from '../services/api';
import { errMsg } from '../utils/format';

/** GET helper with loading/error state. Re-fetches when url/params change. `reload()` forces a refresh. */
export function useFetch(url, params, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  const key = JSON.stringify([url, params]);
  const seq = useRef(0);

  const run = useCallback(async () => {
    if (!enabled || !url) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const d = await get(url, params);
      if (id === seq.current) { setData(d); setError(null); }
    } catch (e) {
      if (id === seq.current) setError(errMsg(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  useEffect(() => { run(); }, [run]);
  return { data, loading, error, reload: run, setData };
}

export function useDebounce(value, delay = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
