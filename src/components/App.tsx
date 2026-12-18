'use client';
import { SokTab } from './SokTab';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StoreProvider, useStore } from '@/lib/store';
import { Icon, InfoProvider, revealField } from './ui';
import { TurntableBg } from './Turntable';
import { applyTheme, readTheme } from '@/lib/theme';
import { startAutoUpdate } from '@/lib/autoUpdate';
import { StackProvider, useStack, type View } from './stack';
import { CollectionTab } from './CollectionTab';
import { EditRecord, RecordDetail } from './RecordDetail';
import { MyProfile } from './Profile';
import { NewPassword } from './NewPassword';
import { FotaTab, GuiderTab } from './OtherTabs';
import { ButikerTab } from './ButikerTab';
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
    case 'record': return <RecordDetail recordId={v.recordId} play={v.play} />;
    case 'edit': return <EditRecord recordId={v.recordId} />;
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

  // Safari på iPhone visar bara tryck-effekten (:active) om sidan lyssnar på touchstart.
  useEffect(() => {
    const noop = () => {};
    document.addEventListener('touchstart', noop, { passive: true });
    return () => document.removeEventListener('touchstart', noop);
  }, []);

  // iPhone kan skjuta upp hela sidan (t.ex. efter tangentbord eller zoom på kartan) så att
  // menyn hamnar utanför skärmen. Sidan ska aldrig scrolla, bara vyerna inuti, så vi lägger tillbaka den.
  useEffect(() => {
    const back = () => {
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
      // De yttre ramarna (.app och .panes) ska aldrig vara scrollade, bara vyerna inuti.
      for (const el of document.querySelectorAll<HTMLElement>('.app, .panes, .pane')) if (el.scrollTop || el.scrollLeft) el.scrollTo(0, 0);
    };
    document.addEventListener('scroll', back, true);
    const vv = window.visualViewport;
    window.addEventListener('scroll', back);
    window.addEventListener('focusout', back);
    vv?.addEventListener('resize', back);
    return () => {
      window.removeEventListener('scroll', back);
      document.removeEventListener('scroll', back, true);
      window.removeEventListener('focusout', back);
      vv?.removeEventListener('resize', back);
    };
  }, []);

  // Tangentbordet på iPhone lägger sig över sidan utan att göra den mindre. Vi räknar ut var
  // tangentbordet börjar (--kb är dess höjd), krymper appen och rutorna så att de slutar ovanför det,
  // och scrollar fram fältet man skriver i.
  // Som hemskärmsapp rapporterar iPhone inte alltid tangentbordet (visualViewport krymper inte, eller
  // bara lite), så på pekskärmar uppskattar vi då höjden: ungefär 45 % av skärmen stående.
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    // Bara telefoner: en iPad med eget tangentbord ska inte krympa appen i onödan.
    const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    const isField = (el: Element | null): el is HTMLElement =>
      !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|file|range|color|hidden)$/i.test((el as HTMLInputElement).type)) || (el as HTMLElement).isContentEditable);
    // Skärmens fulla höjd utan tangentbord, per läge (stående/liggande).
    const full = { p: 0, l: 0 };
    const mode = () => (window.innerWidth > window.innerHeight ? 'l' : 'p');
    const remember = () => {
      if (isField(document.activeElement)) return;
      const m = mode();
      full[m] = Math.max(full[m], window.innerHeight);
    };
    let kbNow = 0;
    const reveal = () => {
      const el = document.activeElement;
      if (isField(el)) revealField(el, window.innerHeight - kbNow);
    };
    let timers: number[] = [];
    const later = () => {
      timers.forEach(clearTimeout);
      // Tangentbordet glider upp under ungefär en tredjedels sekund, så vi kollar några gånger.
      timers = [50, 200, 400, 700].map((ms) => window.setTimeout(reveal, ms));
    };
    const measure = () => {
      remember();
      const h = window.innerHeight;
      const visBottom = vv ? vv.offsetTop + vv.height : h;
      let kbTop = visBottom;
      const focused = isField(document.activeElement);
      if (focused && touch) {
        const m = mode();
        const base = full[m] || h;
        const guess = base * (m === 'p' ? 0.55 : 0.4);
        // Om webbläsaren inte säger att tangentbordet är uppe använder vi uppskattningen.
        if (h - visBottom < 120) kbTop = Math.min(kbTop, guess);
      }
      const kb = Math.max(0, Math.round(h - kbTop));
      const open = focused && kb > 80;
      kbNow = open ? kb : 0;
      root.style.setProperty('--kb', kbNow + 'px');
      root.classList.toggle('kb-open', open);
      if (open) later();
    };
    let t = 0;
    const soon = () => {
      clearTimeout(t);
      t = window.setTimeout(measure, 30);
    };
    measure();
    vv?.addEventListener('resize', measure);
    vv?.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    document.addEventListener('focusin', soon);
    document.addEventListener('focusout', soon);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(t);
      vv?.removeEventListener('resize', measure);
      vv?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      document.removeEventListener('focusin', soon);
      document.removeEventListener('focusout', soon);
    };
  }, []);

  // Valt färgtema (sätts redan innan sidan ritas, här uppdateras också statusradens färg).
  useEffect(() => applyTheme(readTheme()), []);
  useEffect(() => startAutoUpdate(), []);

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
            {/* Bara en mörk list bakom telefonens statusrad. Rubriken är borttagen för att ge mer plats. */}
            <header className="app-head" aria-hidden />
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
                  <SokTab />
                </Pane>
              </StackProvider>
              <StackProvider>
                <Pane active={tab === 'butiker'}>
                  <ButikerTab active={tab === 'butiker'} />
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
                <button key={t.id} type="button" className={'tabbtn' + (tab === t.id ? ' on' : '')} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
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
  return (
    <StoreProvider>
      <StartLink />
      <Shell />
      <NewPassword />
    </StoreProvider>
  );
}

/** Engångslänk ?start=exempel: lägger in Hans exempelskivor i en tom samling. */
function StartLink() {
  const { data, dispatch } = useStore();
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.get('start') !== 'exempel') return;
    u.searchParams.delete('start');
    history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
    if (data.records.length) return;
    import('@/data/testdata').then(({ hansStart }) => dispatch({ type: 'restore', data: hansStart() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
