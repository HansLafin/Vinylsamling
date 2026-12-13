'use client';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LMap, Marker } from 'leaflet';
import { useStore } from '@/lib/store';
import { PREVIEW } from '@/lib/store';
import { fetchShops, km, SWEDEN, townPos, type Shop } from '@/lib/shops';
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

export function ButikerTab({ active }: { active: boolean }) {
  const { me } = useStore();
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
    if (!m || !shops) return;
    let alive = true;
    import('leaflet').then((L) => {
      if (!alive) return;
      markers.current.forEach((mk) => mk.remove());
      markers.current.clear();
      for (const s of shops) {
        const icon = L.divIcon({ className: 'pin' + (s.vinyl ? ' pin-vinyl' : ''), html: '<span></span>', iconSize: [26, 26], iconAnchor: [13, 26] });
        const mk = L.marker([s.lat, s.lon], { icon, title: s.name, keyboard: true }).addTo(m);
        mk.on('click', () => setSel(s));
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
  }, [shops, mapReady]);

  const near = useMemo(
    () =>
      (shops ?? [])
        .map((s) => ({ s, d: km(center, s) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 12),
    [shops, center],
  );

  const show = (s: Shop) => {
    setSel(s);
    map.current?.setView([s.lat, s.lon], Math.max(map.current.getZoom(), 15));
    scrollInView(host.current, 'start');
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
        <Info text="Skivbutiker från OpenStreetMap, en öppen karta som alla kan rätta. Gröna nålar är butiker med vinyl eller begagnat. Öppettider kan vara gamla, så kontrollera före besök. Skivmässor finns inte med än." />
      </div>
      {locMsg && <p className="status-box">{locMsg}</p>}
      <div className="map" ref={host} role="application" aria-label="Karta med skivbutiker" />
      {!shops && <p className="status-box">Hämtar butiker …</p>}
      {error && (
        <div className="status-box">
          <p>{error}</p>
          <button type="button" className="btn btn-green btn-sm" onClick={() => setShops(null)}>
            Försök igen
          </button>
        </div>
      )}
      {shops && shops.length > 0 && <p className="muted small">{shops.length} butiker i Sverige. De närmaste står under kartan.</p>}

      {sel && (
        <section className="card shop-card">
          <div className="sheet-head">
            <h2>{sel.name}</h2>
            <CloseButton onClick={() => setSel(null)} />
          </div>
          {sel.address && <p>{sel.address}</p>}
          {me2 && <p className="muted small">{km(me2, sel).toFixed(1).replace('.', ',')} km från dig</p>}
          <div className="erow">
            <span className="flabel">Öppettider</span>
            <span>{sel.hours ?? 'Saknas i OpenStreetMap'}</span>
          </div>
          <p className="muted small">Kontrollera före besök. Källa: OpenStreetMap{fetchedAt ? `, hämtat ${new Date(fetchedAt).toLocaleDateString('sv-SE')}` : ''}.</p>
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
        </section>
      )}

      {near.length > 0 && (
        <section className="card">
          <h2>Närmast {me2 ? 'dig' : 'kartans mitt'}</h2>
          <ul className="slist">
            {near.map(({ s, d }) => (
              <li key={s.id} className="srow">
                <button type="button" className="srow-main" onClick={() => show(s)}>
                  <span className={'dot' + (s.vinyl ? ' on' : '')} aria-hidden />
                  <span className="stext">
                    <b>{s.name}</b>
                    <span className="muted small">
                      {d.toFixed(1).replace('.', ',')} km{s.city ? ` · ${s.city}` : ''}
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
