'use client';
import { listText, prepareListShare, sendPreparedShare, type PreparedShare } from '@/lib/share';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER, visibleRecords } from '@/lib/selectors';
import { activeKeys, applyFilters, countFor, filterLabel, groupOf, searchList, sortList, SORT_LABEL, type FilterKey, type Filters, type SortKey } from '@/lib/filters';
import { MY_RATING_LABEL, type MyRating, type Profile, type RecordView } from '@/lib/types';
import { Avatar, CloseButton, Info, Segmented } from './ui';
import { Gallery } from './Gallery';
import { AzIndex } from './AzIndex';
import { TipsCard } from './Tips';
import { useGenreFill } from './GenreFill';
import { useCloudAuto } from './CloudBackup';
import { useStack } from './stack';
import { useAppUi } from './appui';
import { exampleStart } from '@/data/testdata';

export function ProfileRow() {
  const { me } = useStore();
  const { push } = useStack();
  return (
    <div className="profile-row" role="list" aria-label="Profil">
      <button type="button" role="listitem" className="prof press" onClick={() => push({ kind: 'profile' })}>
        <Avatar profile={me} size={46} ring />
        <span>{me.name.trim() || 'Min profil'}</span>
      </button>
    </div>
  );
}

const SORT_KEY = 'myvinylworld.sort.v1';

export function CollectionTab() {
  const { data, me } = useStore();
  useGenreFill();
  useCloudAuto();
  const { push } = useStack();
  const { justAdded } = useAppUi();
  const [view, setView] = useState<'owned' | 'wanted' | 'tips'>('owned');
  // Åt vilket håll listan glider in: från höger när du går åt höger (Äger → Tips), annars från vänster.
  const ORDER = ['owned', 'wanted', 'tips'];
  const prevView = useRef(view);
  const fromLeft = useRef(false);
  if (prevView.current !== view) {
    fromLeft.current = ORDER.indexOf(view) < ORDER.indexOf(prevView.current);
    prevView.current = view;
  }
  const swapClass = 'view-swap' + (fromLeft.current ? ' from-left' : '');
  const seg: 'owned' | 'wanted' = view === 'wanted' ? 'wanted' : 'owned';
  const setSeg = setView;
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  // Egen sortering för Äger och Önskelista. Önskelistan visar ditt betyg först om du inte valt något annat.
  // Valet sparas i telefonen.
  const [sorts, setSorts] = useState<Record<'owned' | 'wanted', SortKey>>(() => {
    const def = { owned: 'artist' as SortKey, wanted: 'mine' as SortKey };
    try {
      const v = JSON.parse(localStorage.getItem(SORT_KEY) ?? 'null');
      return { owned: v?.owned in SORT_LABEL ? v.owned : def.owned, wanted: v?.wanted in SORT_LABEL ? v.wanted : def.wanted };
    } catch {
      return def;
    }
  });
  const sort = sorts[seg];
  const setSort = (k: SortKey) =>
    setSorts((cur) => {
      const next = { ...cur, [seg]: k };
      try {
        localStorage.setItem(SORT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  const [sheet, setSheet] = useState<'filter' | null>(null);
  const [newId, setNewId] = useState<string | null>(null);

  const base = useMemo(() => visibleRecords(data, me.id, me.id, seg), [data, me.id, seg]);
  const shown = useMemo(() => sortList(applyFilters(searchList(base, q), filters), sort), [base, q, filters, sort]);

  // Ny skiva: visa rätt lista, se till att inget gammalt filter gömmer den, scrolla fram.
  useEffect(() => {
    if (!justAdded) return;
    setSeg(justAdded.status);
    const v = visibleRecords(data, me.id, me.id, justAdded.status).find((x) => x.record.id === justAdded.id);
    if (v) {
      if (!searchList([v], q).length) setQ('');
      if (!applyFilters([v], filters).length) setFilters({});
    }
    setNewId(justAdded.id);
    const t = setTimeout(() => setNewId(null), 8000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justAdded]);

  const [sharing, setSharing] = useState(false);
  const [prepared, setPrepared] = useState<PreparedShare | null>(null);
  // Länken görs i förväg, så att ett enda tryck skickar den (iPhone kräver att delningen startar direkt i trycket).
  useEffect(() => {
    let live = true;
    setPrepared(null);
    const t = setTimeout(() => {
      prepareListShare(me.name, base, seg, sort).then((p) => live && setPrepared(p), () => {});
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [seg, base, me.name, sort]);
  const shareText = useMemo(() => listText(me.name, base, seg), [seg, me.name, base]);
  const keys = activeKeys(filters);
  const removeFilter = (k: FilterKey) => setFilters((f) => ({ ...f, [k]: undefined }));
  const open = (v: RecordView) => push({ kind: 'record', recordId: v.record.id });

  // Höjden på de fasta menyerna överst, så att grupprubrikerna stannar precis under dem.
  const headRef = useRef<HTMLDivElement>(null);
  const [headH, setHeadH] = useState(0);
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setHeadH(el.offsetHeight));
    ro.observe(el);
    setHeadH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);
  const stickTop = Math.max(0, headH - 5);
  const grouping = useMemo(() => (view === 'tips' ? undefined : groupOf(sort)), [view, sort]);
  const letters = useMemo(() => {
    if (!grouping?.letter || shown.length < 20) return [];
    const out: string[] = [];
    for (const v of shown) {
      const l = grouping.letter(v);
      if (!out.includes(l)) out.push(l);
    }
    return out.length >= 2 ? out : [];
  }, [grouping, shown]);

  const items = shown.map((view) => ({
    view,
    isNew: view.record.id === newId,
  }));

  return (
    <div className="page">
      <ProfileRow />
      {data.records.length === 0 && <Welcome />}
      <div className="coll-head" ref={headRef}>
      <Segmented
        label="Samlingen"
        value={view}
        onChange={setView}
        options={[
          { value: 'owned', label: 'Äger' },
          { value: 'wanted', label: 'Önskelista' },
          { value: 'tips', label: 'Tips' },
        ]}
      />
      {view !== 'tips' && (
        <>
      <div className="toolbar">
        <div className="search">
          <input type="search" inputMode="search" placeholder="Sök" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Sök i samlingen" />
          {q && (
            <button type="button" className="clear" aria-label="Rensa sökningen" onClick={() => setQ('')}>
              ✕
            </button>
          )}
        </div>
        <button type="button" className={'btn ' + (keys.length ? 'btn-green' : 'btn-dark')} onClick={() => setSheet('filter')}>
          Filtrera{keys.length ? ` (${keys.length})` : ''}
        </button>
        <label className="sort">
          <span className="sr">Sortera</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sortera">
            {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                Sortera: {SORT_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {keys.length > 0 && (
        <div className="chips">
          {keys.map((k) => (
            <button key={k} type="button" className="chip on" onClick={() => removeFilter(k)} aria-label={`Ta bort filter ${filterLabel(k, filters)}`}>
              {filterLabel(k, filters)} <b>{countFor(base, k, filters)}</b> ✕
            </button>
          ))}
          <button type="button" className="chip" onClick={() => setFilters({})}>
            Rensa alla filter
          </button>
        </div>
      )}
        </>
      )}
      {letters.length > 0 && <AzIndex key={view} letters={letters} headRef={headRef} />}
      </div>

      {view === 'tips' ? (
        <div key="tips" className={swapClass}>
          <TipsCard />
        </div>
      ) : (
        <>

      <div className="list-head">
        <span>
          {shown.length} {shown.length === 1 ? 'skiva' : 'skivor'}
        </span>
        <span className="share-ctl">
            <button
              type="button"
              className="btn btn-green btn-sm"
              disabled={!shareText || sharing}
              onClick={async () => {
                if (prepared) {
                  await sendPreparedShare(prepared);
                  return;
                }
                setSharing(true);
                try {
                  setPrepared(await prepareListShare(me.name, base, seg, sort));
                } finally {
                  setSharing(false);
                }
              }}
            >
              {sharing ? 'Gör länken …' : 'Dela'}
            </button>
            <Info text={`Öppnar telefonens delningsmeny, så att du kan skicka som SMS, mejl eller på annat sätt. Du skickar en länk till en sida med ${seg === 'owned' ? 'hela samlingen' : 'hela önskelistan'}: omslag, album och artist, i samma ordning som du sorterat. Listan ligger i själva länken, så den räcker för tusentals skivor. Värden och anteckningar skickas aldrig.`} />
          </span>
      </div>

      <div key={view} className={swapClass} style={{ ['--stick' as string]: `${stickTop}px` }}>
      <Gallery items={items} groupOf={grouping} stickTop={stickTop} badge={seg === 'wanted' ? (v) => (v.record.myRating ? MY_RATING_LABEL[v.record.myRating] : null) : undefined} onOpen={open} onPlay={(v) => push({ kind: 'record', recordId: v.record.id, play: true })} scrollToId={newId} empty={q || keys.length ? 'Inga skivor matchar.' : seg === 'owned' ? 'Inga skivor ännu.' : 'Önskelistan är tom.'} />
      </div>
        </>
      )}

      {sheet === 'filter' && (
        <FilterSheet
          list={base}
          filters={filters}
          onPick={(f) => {
            setFilters(f);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

function FilterSheet({ list, filters, onPick, onClose }: { list: RecordView[]; filters: Filters; onPick: (f: Filters) => void; onClose: () => void }) {
  const uniq = <T,>(xs: (T | null | undefined)[]) => [...new Set(xs.filter((x): x is T => x != null && x !== ''))];
  const artists = uniq(list.map((v) => v.release.artist)).sort((a, b) => a.localeCompare(b, 'sv'));
  const countries = uniq(list.map((v) => v.release.country)).sort((a, b) => a.localeCompare(b, 'sv'));
  // Genre: samma genre med olika stavning (pop/Pop) räknas som en.
  const genres = [...new Map(list.filter((v) => v.release.genre?.trim()).map((v) => [v.release.genre!.trim().toLowerCase(), v.release.genre!.trim()])).values()].sort((a, b) => a.localeCompare(b, 'sv'));

  function Opt<K extends FilterKey>({ k, v, label }: { k: K; v: Filters[K]; label: string }) {
    const on = filters[k] === v;
    const n = countFor(list, k, { ...filters, [k]: v });
    // Val som inte ger några skivor visas inte (utom det som redan är valt).
    if (n === 0 && !on) return null;
    return (
      <button type="button" className={'chip' + (on ? ' on' : '')} onClick={() => onPick({ ...filters, [k]: on ? undefined : v })}>
        {label} <b>{n}</b>
      </button>
    );
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Filtrera" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Filtrera</h2>
          <CloseButton onClick={onClose} />
        </div>
        {artists.length > 0 && (
          <>
            <h3>Artist</h3>
            <div className="chips">{artists.map((a) => <Opt key={a} k="artist" v={a} label={a} />)}</div>
          </>
        )}
        <h3>Betyg</h3>
        <div className="chips">
          {(['mycket_bra', 'bra', 'dalig'] as MyRating[]).map((k) => (
            <Opt key={k} k="rating" v={k} label={MY_RATING_LABEL[k]} />
          ))}
          <Opt k="rating" v="none" label="Inget betyg" />
        </div>
        <h3>Skick</h3>
        <div className="chips">{CONDITION_ORDER.map((c) => <Opt key={c} k="condition" v={c} label={CONDITION_LABEL[c]} />)}</div>
        <h3>Genre</h3>
        {genres.length > 0 ? (
          <div className="chips">{genres.map((g) => <Opt key={g} k="genre" v={g} label={g} />)}</div>
        ) : (
          <p className="muted small">Ingen genre hämtad ännu. Appen hämtar den för dina skivor efter hand.</p>
        )}
        <h3>Pressningsland</h3>
        {countries.length > 0 ? (
          <div className="chips">{countries.map((c) => <Opt key={c} k="country" v={c} label={c} />)}</div>
        ) : (
          <p className="muted small">Inga skivor har pressningsland ifyllt. Fyll i det under Om skivan på skivans sida.</p>
        )}
      </div>
    </div>
  );
}

function Welcome() {
  const { data, me, dispatch } = useStore();
  const { setTab } = useAppUi();
  return (
    <section className="card welcome">
      <h2>Välkommen till MyVinylWorld!</h2>
      <p className="muted">Allt sparas bara i den här telefonen. Börja med att skriva ditt namn och lägga till dina skivor.</p>
      <label className="erow">
        <span className="flabel">Ditt namn</span>
        <input value={me.name} placeholder="Ditt namn" onChange={(e) => dispatch({ type: 'updateProfile', patch: { name: e.target.value } })} />
      </label>
      <div className="row-btns">
        <button type="button" className="btn btn-green" onClick={() => setTab('fota')}>
          Lägg till skiva
        </button>
        <button type="button" className="btn btn-green" onClick={() => setTab('sok')}>
          Sök album
        </button>
      </div>
      <button type="button" className="btn btn-dark btn-block" onClick={() => dispatch({ type: 'restore', data: exampleStart(data) })}>
        Visa med exempelskivor
      </button>
      <p className="muted small">Vill du börja om senare: Min profil, sedan Radera allt i telefonen. Eller ta bort en skiva i taget.</p>
    </section>
  );
}
