import { useEffect, useState } from 'react';

const query = (q) => (typeof window !== 'undefined' ? window.matchMedia(q).matches : false);

export function useMediaQuery(q) {
  const [matches, setMatches] = useState(() => query(q));
  useEffect(() => {
    const mql = window.matchMedia(q);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [q]);
  return matches;
}

/** true trên thiết bị có chuột chính xác (desktop) */
export const useFinePointer = () => useMediaQuery('(hover: hover) and (pointer: fine)');
export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');
export const isFinePointer = () => query('(hover: hover) and (pointer: fine)');
