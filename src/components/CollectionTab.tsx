'use client';
import { listText, prepareListShare, sendPreparedShare, type PreparedShare } from '@/lib/share';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { CONDITION_LABEL, CONDITION_ORDER, formatSek, visibleRecords } from '@/lib/selectors';
import { activeKeys, applyFilters, countFor, filterLabel, searchList, sortList, SORT_LABEL, VALUE_LABEL, type FilterKey, type Filters, type SortKey } from '@/lib/filters';
import type { Profile, RecordView } from '@/lib/types';
import { Avatar, CloseButton, Info, Segmented } from './ui';
import { Gallery } from './Gallery';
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

export function CollectionTab() {
  const { data, me } = useStore();
  const { push } = useStack();
  const { justAdded } = useAppUi();
  const [seg, setSeg] = useState<'owned' | 'wanted'>('owned');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [sort, setSort] = useState<SortKey>('artist');
  const [sheet, setSheet] = useState<'filter' | 'total' | null>(null);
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
      prepareListShare(me.name, base, seg).then((p) => live && setPrepared(p), () => {});
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [seg, base, me.name]);
  const shareText = useMemo(() => listText(me.name, base, seg), [seg, me.name, base]);
  const keys = activeKeys(filters);
  const removeFilter = (k: FilterKey) => setFilters((f) => ({ ...f, [k]: undefined }));
  const open = (v: RecordView) => push({ kind: 'record', recordId: v.record.id });

  const items = shown.map((view) => ({
    view,
    isNew: view.record.id === newId,
  }));

  return (
    <div className="page">
      <ProfileRow />
      {data.records.length === 0 && <Welcome />}
      <Segmented
        label="Samlingen"
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'owned', label: 'Äger' },
          { value: 'wanted', label: 'Önskelista' },
        ]}
      />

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
                {SORT_LABEL[k]}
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

      <div className="list-head">
        <span>
          {shown.length} {shown.length === 1 ? 'skiva' : 'skivor'}
        </span>
        <span className="share-ctl">
          {seg === 'owned' && (
            <button type="button" className="link" onClick={() => setSheet('total')}>
              Totalt värde
            </button>
          )}
          {seg === 'owned' && (
            <button type="button" className="link" onClick={() => push({ kind: 'stats' })}>
              Statistik
            </button>
          )}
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
                  setPrepared(await prepareListShare(me.name, base, seg));
                } finally {
                  setSharing(false);
                }
              }}
            >
              {sharing ? 'Gör länken …' : 'Dela via SMS'}
            </button>
            <Info text={`Skickar en länk till en sida med ${seg === 'owned' ? 'hela samlingen' : 'hela önskelistan'}: omslag, album och artist. Listan ligger i själva länken, så den räcker för tusentals skivor. Värden och anteckningar skickas aldrig.`} />
          </span>
      </div>

      <Gallery items={items} onOpen={open} onPlay={(v) => push({ kind: 'record', recordId: v.record.id, play: true })} scrollToId={newId} empty={q || keys.length ? 'Inga skivor matchar.' : seg === 'owned' ? 'Inga skivor ännu.' : 'Önskelistan är tom.'} />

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
      {sheet === 'total' && <TotalSheet onClose={() => setSheet(null)} onOpen={open} />}
    </div>
  );
}

function FilterSheet({ list, filters, onPick, onClose }: { list: RecordView[]; filters: Filters; onPick: (f: Filters) => void; onClose: () => void }) {
  const [pressing, setPressing] = useState(filters.pressing ?? '');
  const uniq = <T,>(xs: (T | null | undefined)[]) => [...new Set(xs.filter((x): x is T => x != null && x !== ''))];
  const artists = uniq(list.map((v) => v.release.artist)).sort((a, b) => a.localeCompare(b, 'sv'));
  const countries = uniq(list.map((v) => v.release.country)).sort((a, b) => a.localeCompare(b, 'sv'));
  const decades = uniq(list.map((v) => (v.release.year ? Math.floor(v.release.year / 10) * 10 : null))).sort();

  function Opt<K extends FilterKey>({ k, v, label }: { k: K; v: Filters[K]; label: string }) {
    const on = filters[k] === v;
    const n = countFor(list, k, { ...filters, [k]: v });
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
        <h3>Artist</h3>
        <div className="chips">{artists.map((a) => <Opt key={a} k="artist" v={a} label={a} />)}</div>
        <h3>Utgivningsland</h3>
        <div className="chips">{countries.map((c) => <Opt key={c} k="country" v={c} label={c} />)}</div>
        <h3>År</h3>
        <div className="chips">{decades.map((d) => <Opt key={d} k="decade" v={d} label={`${d}-tal`} />)}</div>
        <h3>Skick</h3>
        <div className="chips">{CONDITION_ORDER.map((c) => <Opt key={c} k="condition" v={c} label={CONDITION_LABEL[c]} />)}</div>
        <h3>Värde</h3>
        <div className="chips">{(Object.keys(VALUE_LABEL) as (keyof typeof VALUE_LABEL)[]).map((k) => <Opt key={k} k="value" v={k} label={VALUE_LABEL[k]} />)}</div>
        <h3>Tillagd</h3>
        <div className="chips">
          <Opt k="added" v={7} label="Senaste 7 dagarna" />
          <Opt k="added" v={30} label="Senaste 30 dagarna" />
        </div>
        <h3>Pressning innehåller</h3>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            onPick({ ...filters, pressing: pressing.trim() || undefined });
          }}
        >
          <input value={pressing} onChange={(e) => setPressing(e.target.value)} placeholder="Katalog, matris, bolag …" enterKeyHint="search" />
          <button type="submit" className="btn btn-green">
            Visa skivorna
          </button>
        </form>
      </div>
    </div>
  );
}

function TotalSheet({ onClose, onOpen }: { onClose: () => void; onOpen: (v: RecordView) => void }) {
  const { data, me } = useStore();
  const owned = visibleRecords(data, me.id, me.id, 'owned');
  const valued = owned.filter((v) => v.valuation);
  const total = valued.reduce((s, v) => s + v.valuation!.valueSek, 0);
  const top = [...valued].sort((a, b) => b.valuation!.valueSek - a.valuation!.valueSek)[0];
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Totalt värde" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Totalt värde på samlingen</h2>
          <CloseButton onClick={onClose} />
        </div>
        <p className="big-value">
          {formatSek(total)}
          <Info text={`Summan av dina värden för ${valued.length} av ${owned.length} ägda skivor. Skivor utan värde räknas inte. Värdet sätter du på varje skiva under Värde & pris, själv eller med Discogs prisförslag.`} />
        </p>
        {top && (
          <button type="button" className="row-link" onClick={() => onOpen(top)}>
            Dyraste skivan: {top.release.artist} – {top.release.title}
          </button>
        )}
      </div>
    </div>
  );
}

/** Visas när samlingen är tom: första steget, och engångsflytten av Hans skivor. */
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
