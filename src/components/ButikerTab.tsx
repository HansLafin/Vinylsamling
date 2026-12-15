'use client';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LMap, Marker } from 'leaflet';
import { useStore } from '@/lib/store';
import { PREVIEW } from '@/lib/store';
import { fetchShops, km, SWEDEN, townPos, type Shop } from '@/lib/shops';
import { fetchShopEdits, humanHours, mergeShops, type ShopEdit } from '@/lib/shopEdits';
import { ShopForm } from './ShopForm';
import { pushVisit, syncVisits, type FriendVisit } from '@/lib/shopVisits';
import type { ShopVisit } from '@/lib/types';
/** Kartans startläge: från Skåne upp till Västerbotten. */
const START_BOUNDS: [[number, number], [number, number]] = [[55.35, 11.2], [64.3, 20.4]];
import { CloseButton, Info, scrollInView } from './ui';

// Butiker: karta med skivbutiker från OpenStreetMap (Leaflet, ingen nyckel).
// Kartan startar på personens hemort. Tryck på en nål för butikens uppgifter.

const CACHE = 'vinylsamling.shops.v1';

function loadCached(): { shops: Shop[]; fetchedAt: string } | null {
  try {
    const raw = localStorage.getItem(CACHE);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return Date.now() - new Date(d.savedAt).getTime() < 7 * 864e5 ? d : null;
  } catch {
    return null;
  }
}

/** Flyttar kartan så att nålen hamnar i övre delen av skärmen, ovanför butikens ruta. */
function keepAboveSheet(m: LMap, mk: Marker) {
  const el = mk.getElement();
  const box = m.getContainer().getBoundingClientRect();
  if (!el) return;
  const y = el.getBoundingClientRect().top;
  const target = Math.max(box.top + 40, window.innerHeight * 0.22);
  if (y > target + 10 || y < box.top) m.panBy([0, y - target], { animate: true });
}

/** Färg för en besökt butik: guld 4–5 stjärnor, silver 3, brons 1–2, vit utan betyg. */
function medalOf(v: ShopVisit | undefined) {
  const n = v?.rating ?? 0;
  return n >= 4 ? 'gold' : n === 3 ? 'silver' : n >= 1 ? 'bronze' : 'white';
}
const PIN_STATES = ['pin-visited', 'pin-gold', 'pin-silver', 'pin-bronze', 'pin-white', 'pin-friend'];
/** Klasser för en nål: stjärna i betygets färg om du varit där, blå om bara en vän varit där. */
function pinClasses(v: ShopVisit | undefined, fr: FriendVisit[] | undefined): string[] {
  if (v?.visitedAt || v?.rating) return ['pin-visited', `pin-${medalOf(v)}`];
  return (fr ?? []).some((f) => f.visitedAt || f.rating) ? ['pin-friend'] : [];
}

export function ButikerTab({ active }: { active: boolean }) {
  const { me, data, dispatch } = useStore();
  const visits = data.shopVisits ?? {};
  const [friends, setFriends] = useState<Record<string, FriendVisit[]>>({});
  /** Besökt eller betygsatt av dig (en anteckning ensam räknas inte som besök). */
  const been = (id: string) => !!(visits[id]?.visitedAt || visits[id]?.rating);
  const medal = (id: string) => medalOf(visits[id]);
  /** Vänner som besökt eller betygsatt butiken. */
  const frBeen = (id: string) => (friends[id] ?? []).filter((f) => f.visitedAt || f.rating);
  const setVisit = (id: string, patch: { visitedAt?: string | null; rating?: number | null; note?: string | null }) => {
    dispatch({ type: 'setShopVisit', id, patch });
    const next: ShopVisit = { ...(visits[id] ?? {}) };
    if (patch.visitedAt !== undefined) next.visitedAt = patch.visitedAt ?? undefined;
    if (patch.rating !== undefined) next.rating = patch.rating ?? undefined;
    if (patch.note !== undefined) next.note = (patch.note ?? '').trim().slice(0, 500) || undefined;
    pushVisit(id, next).catch(() => {});
  };
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const [mapReady, setMapReady] = useState(false);
  const [shops, setShops] = useState<Shop[] | null>(null);
  const fitted = useRef(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Shop | null>(null);
  const [center, setCenter] = useState<{ lat: number; lon: number }>(() => {
    const p = townPos(me.hometown) ?? SWEDEN;
    return { lat: p[0], lon: p[1] };
  });
  const [me2, setMe2] = useState<{ lat: number; lon: number } | null>(null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  // Rättelser och nya butiker från användarna, och den extra listan från webben.
  const [edits, setEdits] = useState<ShopEdit[]>([]);
  const [web, setWeb] = useState<Shop[]>([]);
  const [form, setForm] = useState<{ shop: Shop | null } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const loadEdits = () => fetchShopEdits().then(setEdits, () => {});
  useEffect(() => {
    if (!active || PREVIEW) return;
    loadEdits();
    fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/shops-extra.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Shop[]) => setWeb(Array.isArray(list) ? list.map((x, i) => ({ ...x, id: x.id || `web/${i}`, vinyl: x.vinyl ?? true, source: 'web' as const })) : []))
      .catch(() => {});
  }, [active]);
  const all = useMemo(() => (shops ? mergeShops(shops, web, edits) : null), [shops, web, edits]);
  // Valda butiken följer med när uppgifterna ändras.
  useEffect(() => {
    if (!sel || !all) return;
    const now = all.find((x) => x.id === sel.id || (sel.baseId && x.baseId === sel.baseId) || (sel.editId && x.editId === sel.editId));
    if (!now) setSel(null);
    else if (now !== sel) setSel(now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all]);

  // Hämta butikerna en gång när fliken öppnas första gången.
  useEffect(() => {
    if (!active || shops) return;
    const c = loadCached();
    if (c) {
      setShops(c.shops);
      setFetchedAt(c.fetchedAt);
      return;
    }
    if (PREVIEW) {
      setShops([]);
      setError('Kartan med butiker fungerar i den riktiga appen, inte i förhandsvisningen.');
      return;
    }
    const at = new Date().toISOString();
    setError(null);
    fetchShops((u, i) => fetch(u, i))
      .then((list) => {
        setShops(list);
        setFetchedAt(at);
        try {
          localStorage.setItem(CACHE, JSON.stringify({ shops: list, fetchedAt: at, savedAt: at }));
        } catch {}
      })
      .catch((e) => {
        setShops([]);
        setError(e?.message || 'Butikerna kunde inte hämtas just nu.');
      });
  }, [active, shops]);

  // Skapa kartan första gången fliken syns (Leaflet behöver en synlig ruta).
  useEffect(() => {
    if (!active || map.current || !host.current) return;
    let alive = true;
    import('leaflet').then((L) => {
      if (!alive || !host.current || map.current) return;
      // Startar alltid med södra och mellersta Sverige, från Skåne upp till Västerbotten.
      // zoomSnap 0.1 så att hela området får plats lagom stort, inte ett helt steg för långt ut.
      const m = L.map(host.current, { zoomControl: true, attributionControl: true, zoomSnap: 0.1 });
      m.fitBounds(START_BOUNDS, { padding: [0, 0] });
      // Länkar i kartan ska öppnas utanför appen, annars försvinner appen (och menyn) på hemskärmen.
      m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
      }).addTo(m);
      m.on('moveend', () => {
        const c = m.getCenter();
        setCenter({ lat: c.lat, lon: c.lng });
      });
      map.current = m;
      setMapReady(true);
      setTimeout(() => m.invalidateSize(), 50);
    });
    return () => {
      alive = false;
    };
  }, [active]);

  useEffect(() => {
    if (active) setTimeout(() => map.current?.invalidateSize(), 50);
  }, [active]);

  // Nålar för alla butiker.
  useEffect(() => {
    const m = map.current;
    const shops = all;
    if (!m || !shops) return;
    let alive = true;
    import('leaflet').then((L) => {
      if (!alive) return;
      markers.current.forEach((mk) => mk.remove());
      markers.current.clear();
      for (const s of shops) {
        const icon = L.divIcon({ className: 'pin' + (s.vinyl ? ' pin-vinyl' : '') + pinClasses(visitsRef.current[s.id], friendsRef.current[s.id]).map((c) => ' ' + c).join(''), html: '<span></span>', iconSize: [16, 16], iconAnchor: [8, 16] });
        const mk = L.marker([s.lat, s.lon], { icon, title: s.name, keyboard: true }).addTo(m);
        mk.on('click', () => {
          setSel(s);
          keepAboveSheet(m, mk);
        });
        markers.current.set(s.id, mk);
      }
      // Syns inga butiker där kartan startar: zooma ut så att de närmaste syns.
      if (!fitted.current && shops.length) {
        fitted.current = true;
        const c = m.getCenter();
        const nearest = [...shops].sort((a, b) => km({ lat: c.lat, lon: c.lng }, a) - km({ lat: c.lat, lon: c.lng }, b)).slice(0, 5);
        const inView = shops.some((x) => m.getBounds().contains([x.lat, x.lon]));
        if (!inView) m.fitBounds(L.latLngBounds([[c.lat, c.lng], ...nearest.map((x) => [x.lat, x.lon] as [number, number])]), { padding: [30, 30], maxZoom: 13 });
      }
    });
    return () => {
      alive = false;
    };
  }, [all, mapReady]);

  // Byt färg på nålen direkt när du markerar en butik som besökt.
  const visitsRef = useRef(visits);
  visitsRef.current = visits;
  const friendsRef = useRef(friends);
  friendsRef.current = friends;
  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const el = mk.getElement();
      if (!el) return;
      const want = pinClasses(visits[id], friends[id]);
      for (const c of PIN_STATES) el.classList.toggle(c, want.includes(c));
      el.classList.toggle('pin-sel', sel?.id === id);
    });
  }, [visits, friends, all, mapReady, sel]);

  // Vännernas besök (och dina egna speglas upp) när du öppnar Butiker och är inloggad.
  useEffect(() => {
    if (!active || PREVIEW) return;
    syncVisits(visitsRef.current).then((r) => r && setFriends(r), () => {});
  }, [active]);

  const near = useMemo(
    () =>
      (all ?? [])
        .map((s) => ({ s, d: km(center, s) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 12),
    [all, center],
  );

  const show = (s: Shop) => {
    setSel(s);
    scrollInView(host.current, 'start');
    map.current?.setView([s.lat, s.lon], Math.max(map.current.getZoom(), 15));
    // Efter rullningen: flytta kartan så att butikens nål syns ovanför rutan.
    setTimeout(() => {
      const mk = markers.current.get(s.id);
      if (map.current && mk) keepAboveSheet(map.current, mk);
    }, 450);
  };

  const locate = () => {
    if (!navigator.geolocation) return setLocMsg('Telefonen kan inte visa var du är.');
    setLocMsg('Letar …');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lon: p.coords.longitude };
        setMe2(pos);
        setLocMsg(null);
        map.current?.setView([pos.lat, pos.lon], 13);
      },
      () => setLocMsg('Platsen är inte tillåten. Du kan slå på den i iPhonens inställningar för Safari.'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };


  return (
    <div className="page">
      <h1 className="tab-title">Butiker</h1>
      <div className="row-btns">
        <button type="button" className="btn btn-green btn-sm" onClick={locate}>
          Visa butiker nära mig
        </button>
        <button type="button" className="btn btn-dark btn-sm" onClick={() => { setSel(null); setSaved(null); setForm({ shop: null }); }}>
          Lägg till butik
        </button>
        <Info text="Skivbutiker från OpenStreetMap, en öppen karta som alla kan rätta, plus butiker som ni själva lagt till eller rättat. Gröna nålar är butiker med vinyl eller begagnat. Stjärnor är butiker du besökt: guld för bra betyg, silver för mellan, brons för dåligt och vit utan betyg. Blå nålar har bara dina vänner besökt. Tryck på en nål eller stjärna för att se butiken. Öppettider kan vara gamla, så kontrollera före besök." />
      </div>
      {locMsg && <p className="status-box">{locMsg}</p>}
      <div className="map-wrap">
        <div className="map" ref={host} role="application" aria-label="Karta med skivbutiker" />
        {form && !form.shop && <span className="map-cross" aria-hidden />}
      </div>
      {form && (
        <ShopForm
          shop={form.shop}
          center={center}
          onCancel={() => setForm(null)}
          onSaved={(e, name) => {
            // Visa butiken igen med de nya uppgifterna (följer med när listan laddas om).
            if (form.shop) setSel(form.shop);
            setForm(null);
            setSaved(`Tack! ${name} är sparad och syns nu för alla.`);
            setEdits((cur) => [e, ...cur.filter((x) => x.id !== e.id)]);
            loadEdits();
          }}
        />
      )}
      {saved && <p className="status-box">{saved}</p>}
      {!shops && <p className="status-box">Hämtar butiker …</p>}
      {error && (
        <div className="status-box">
          <p>{web.length > 0 ? 'En del butiker från OpenStreetMap kunde inte hämtas just nu. Listan nedan kan sakna några butiker.' : error}</p>
          <button type="button" className="btn btn-green btn-sm" onClick={() => setShops(null)}>
            Försök igen
          </button>
        </div>
      )}

      {sel && (
        <div className="sheet-bg shop-sheet-bg">
        <section className="sheet shop-card" role="dialog" aria-label={sel.name} onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head">
            <h2>{sel.name}</h2>
            <CloseButton onClick={() => setSel(null)} />
          </div>
          <div className="erow">
            <span className="flabel">Adress</span>
            {sel.address ? <span>{sel.city && !sel.address.includes(sel.city) ? `${sel.address}, ${sel.city}` : sel.address}</span> : <span className="missing">Adress saknas. Vägbeskrivningen hittar ändå rätt plats.</span>}
          </div>
          {me2 && <p className="muted small">{km(me2, sel).toFixed(1).replace('.', ',')} km från dig</p>}
          <div className="erow">
            <span className="flabel">Öppettider</span>
            {sel.hours ? <span className="hours">{humanHours(sel.hours)}</span> : <span className="missing">Öppettider saknas. Ring eller titta på butikens webbplats före besök.</span>}
          </div>
          <div className="erow">
            <span className="flabel">Mitt besök</span>
            {(() => {
              const v = visits[sel.id];
              const id = sel.id;
              return (
                <div className="visit">
                  {v?.visitedAt ? (
                    <span className="visit-row">
                      <span className="visit-done">✓ Besökt {new Date(v.visitedAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                      <button type="button" className="textlink inline" onClick={() => setVisit(id, { visitedAt: null, rating: null })} aria-label="Ångra besöket">
                        Ångra
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="btn btn-dark btn-sm" onClick={() => setVisit(id, { visitedAt: new Date().toISOString() })}>
                      Jag har besökt butiken
                    </button>
                  )}
                  <span className="rating-label">
                    Mitt betyg: {v?.rating ? <strong>{v.rating} av 5</strong> : <span className="muted">inget än, tryck på en stjärna</span>}
                  </span>
                  <span className="stars" role="group" aria-label="Mitt betyg">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={'star' + ((v?.rating ?? 0) >= n ? ' on' : '')}
                        aria-label={`${n} av 5`}
                        aria-pressed={(v?.rating ?? 0) >= n}
                        onClick={() => setVisit(id, { rating: v?.rating === n ? null : n, ...(v?.visitedAt ? {} : { visitedAt: new Date().toISOString() }) })}
                      >
                        ★
                      </button>
                    ))}
                  </span>
                  <ShopNote key={id} value={v?.note ?? ''} onSave={(t) => setVisit(id, { note: t || null })} />
                  {(friends[id] ?? []).map((f) => (
                    <span key={f.userId} className="friend-visit">
                      {f.name}:{' '}
                      {[
                        f.visitedAt ? `besökt ${new Date(f.visitedAt).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' })}` : '',
                        f.rating ? '★'.repeat(f.rating) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      {f.note && <span className="friend-note">”{f.note}”</span>}
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>
          {sel.note && !sel.editId && <p className="missing">{sel.note}</p>}
          <p className="muted small">
            Kontrollera före besök. Källa:{' '}
            {sel.editId ? `rättad av en användare ${new Date(sel.editedAt ?? '').toLocaleDateString('sv-SE')}` : sel.source === 'web' ? sel.srcName || 'butikslista från webben' : `OpenStreetMap${sel.alsoFrom ? ` och ${sel.alsoFrom}` : ''}${fetchedAt ? `, hämtat ${new Date(fetchedAt).toLocaleDateString('sv-SE')}` : ''}`}.
          </p>
          <div className="row-btns">
            <a className="btn btn-green btn-sm" href={`https://maps.apple.com/?daddr=${sel.lat},${sel.lon}&q=${encodeURIComponent(sel.name)}`} target="_blank" rel="noreferrer">
              Vägbeskrivning
            </a>
            {sel.website && (
              <a className="btn btn-dark btn-sm" href={sel.website} target="_blank" rel="noreferrer">
                Webbplats
              </a>
            )}
            {sel.phone && (
              <a className="btn btn-dark btn-sm" href={`tel:${sel.phone.replace(/[^+\d]/g, '')}`}>
                Ring
              </a>
            )}
          </div>
          <button type="button" className="textlink" onClick={() => { setSaved(null); setForm({ shop: sel }); setSel(null); }}>
            {sel.address && sel.hours ? 'Rätta uppgifterna' : 'Fyll i det som saknas'}
          </button>
        </section>
        </div>
      )}

      {near.length > 0 && (
        <section className="card">
          <h2>Närmast {me2 ? 'dig' : 'kartans mitt'}</h2>
          <ul className="slist">
            {near.map(({ s, d }) => (
              <li key={s.id} className="srow">
                <button type="button" className="srow-main" onClick={() => show(s)}>
                  <span className={'dot' + (s.vinyl ? ' on' : '') + (been(s.id) ? ` visited ${medal(s.id)}` : frBeen(s.id).length ? ' friend' : '')} aria-hidden />
                  <span className="stext">
                    <b>{s.name}</b>
                    <span className="muted small">
                      {d.toFixed(1).replace('.', ',')} km{s.city ? ` · ${s.city}` : ''}
                      {been(s.id) && <span className={`visit-tag ${medal(s.id)}`}> · Besökt{visits[s.id].rating ? ` ${'★'.repeat(visits[s.id].rating!)}` : ''}</span>}
                      {frBeen(s.id).length ? <span className="friend-tag"> · {frBeen(s.id).map((f) => f.name).join(', ')} har besökt</span> : null}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Din egen anteckning om butiken. Sparas när du trycker Spara eller lämnar rutan. */
function ShopNote({ value, onSave }: { value: string; onSave: (t: string) => void }) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(false);
  useEffect(() => setText(value), [value]);
  const changed = text.trim() !== value.trim();
  const save = () => {
    if (!changed) return;
    onSave(text.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };
  return (
    <div className="shop-note">
      <label className="rating-label" htmlFor="shop-note">
        Min anteckning
      </label>
      <textarea
        id="shop-note"
        className="finput-area"
        rows={2}
        maxLength={500}
        value={text}
        placeholder="Till exempel bra jazzhylla, trevlig personal …"
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
      />
      {changed ? (
        <button type="button" className="btn btn-green btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={save}>
          Spara anteckningen
        </button>
      ) : saved ? (
        <span className="muted small">Sparat ✓</span>
      ) : null}
    </div>
  );
}
