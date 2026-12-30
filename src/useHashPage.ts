import { useSyncExternalStore } from 'react';

const subscribe = (fn: () => void) => { addEventListener('hashchange', fn); return () => removeEventListener('hashchange', fn); };
export const pageHref = (id: string) => `#/page/${id}`;
export const useHashPage = () => useSyncExternalStore(subscribe, () => /^#\/page\/(\w+)$/.exec(location.hash)?.[1] ?? null);
