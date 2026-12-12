'use client';
import { createContext, useContext } from 'react';

export type Tab = 'samlingen' | 'fota' | 'sok' | 'butiker' | 'guider';

export interface AppUi {
  tab: Tab;
  setTab: (t: Tab) => void;
  /** Senast tillagda skivan, för animation 9 (Ny!-märke i ca 8 sekunder). */
  justAdded: { id: string; status: 'owned' | 'wanted'; at: number } | null;
  announceAdded: (id: string, status: 'owned' | 'wanted') => void;
}

export const AppUiCtx = createContext<AppUi | null>(null);
export function useAppUi() {
  const c = useContext(AppUiCtx);
  if (!c) throw new Error('AppUi saknas');
  return c;
}
