'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StoreProvider, useStore } from '@/lib/store';
import { dbEnabled } from '@/lib/db';
import { AuthGate } from './AuthGate';
import { Icon, InfoProvider } from './ui';
import { TurntableBg } from './Turntable';
import { StackProvider, useStack, type View } from './stack';
import { CollectionTab } from './CollectionTab';
import { EditRecord, RecordDetail } from './RecordDetail';
import { ComparePanel, FriendPage, MyProfile } from './Friends';
import { FotaTab, GuiderTab, LaterTab } from './OtherTabs';
import { ImportPanel } from './Import';
import { AppUiCtx, type AppUi, type Tab } from './appui';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'samlingen', label: 'Samlingen', icon: Icon.records },
  { id: 'fota', label: 'Fota skiva', icon: Icon.camera },
  { id: 'sok', label: 'Sök', icon: Icon.search },
  { id: 'butiker', label: 'Butiker', icon: Icon.store },
  { id: 'guider', label: 'Guider', icon: Icon.guide },
];

function renderView(v: View) {
  switch (v.kind) {
    case 'record': return <RecordDetail recordId={v.recordId} />;
    case 'edit': return <EditRecord recordId={v.recordId} />;
    case 'friend': return <FriendPage friendId={v.friendId} />;
    case 'compare': return <ComparePanel friendId={v.friendId} />;
    case 'profile': return <MyProfile />;
    case 'import': return <ImportPanel />;
  }
}

/** En flik: grundvyn plus öppnade vyer ovanpå. Vyerna under ligger kvar med sin scroll. */
function Pane({ active, children }: { active: boolean; children: ReactNode }) {
  const { stack } = useStack();
  return (
    <section className={'pane' + (active ? ' active' : '')} aria-hidden={!active}>
      <div className="layer" data-top={stack.length === 0 || undefined} inert={stack.length > 0 || undefined}>
        {children}
      </div>
      {stack.map((v, i) => (
        <div key={i + v.kind + JSON.stringify(v)} className="layer overlay" data-top={i === stack.length - 1 || undefined} inert={i < stack.length - 1 || undefined}>
          {renderView(v)}
        </div>
      ))}
    </section>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>('samlingen');
  const [justAdded, setJustAdded] = useState<AppUi['justAdded']>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const announceAdded = useCallback((id: string, status: 'owned' | 'wanted') => setJustAdded({ id, status, at: Date.now() }), []);
  const ui = useMemo(() => ({ tab, setTab, justAdded, announceAdded }), [tab, justAdded, announceAdded]);

  // Animation 6: bakgrunden följer scrollen i den synliga vyn (upp till 280 px).
  useEffect(() => {
    const root = rootRef.current!;
    let raf = 0;
    const set = (top: number) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => root.style.setProperty('--par', String(Math.min(top, 800))));
    };
    const onScroll = (e: Event) => {
      const t = e.target as HTMLElement;
      if (t.classList?.contains('layer') && t.dataset.top !== undefined) set(t.scrollTop);
    };
    root.addEventListener('scroll', onScroll, true);
    const top = root.querySelector<HTMLElement>('.pane.active .layer[data-top]');
    set(top?.scrollTop ?? 0);
    return () => root.removeEventListener('scroll', onScroll, true);
  }, [tab]);

  return (
      <InfoProvider>
        <AppUiCtx.Provider value={ui}>
          <div className="app" ref={rootRef}>
            <TurntableBg />
            <ErrorBanner />
            <header className="app-head">
              <span className="logo" aria-hidden>{Icon.records}</span>
              Vinylsamling
            </header>
            <main className="panes">
              <StackProvider>
                <Pane active={tab === 'samlingen'}>
                  <CollectionTab />
                </Pane>
              </StackProvider>
              <StackProvider>
                <Pane active={tab === 'fota'}>
                  <FotaTab />
                </Pane>
              </StackProvider>
              <StackProvider>
                <Pane active={tab === 'sok'}>
                  <LaterTab title="Sök" step={4} text="Smart sökning efter LP-utgåvor, artistens bästa album och butikskoll." />
                </Pane>
              </StackProvider>
              <StackProvider>
                <Pane active={tab === 'butiker'}>
                  <LaterTab title="Butiker" step={7} text="Karta med skivbutiker och skivmässor i hela Sverige." />
                </Pane>
              </StackProvider>
              <StackProvider>
                <Pane active={tab === 'guider'}>
                  <GuiderTab />
                </Pane>
              </StackProvider>
            </main>
            <nav className="tabbar" aria-label="Flikar">
              {TABS.map((t) => (
                <button key={t.id} type="button" className={'tabbtn press' + (tab === t.id ? ' on' : '')} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </nav>
          </div>
        </AppUiCtx.Provider>
      </InfoProvider>
  );
}

function ErrorBanner() {
  const { error, clearError } = useStore();
  if (!error) return null;
  return (
    <div className="error-banner" role="alert">
      <span>{error}</span>
      <button type="button" className="info-x" aria-label="Stäng" onClick={clearError}>
        ✕
      </button>
    </div>
  );
}

export default function App() {
  if (!dbEnabled) {
    return (
      <StoreProvider>
        <Shell />
      </StoreProvider>
    );
  }
  return (
    <AuthGate>
      <Shell />
    </AuthGate>
  );
}
