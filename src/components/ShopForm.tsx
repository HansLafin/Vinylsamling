'use client';
import { useState } from 'react';
import type { Shop } from '@/lib/shops';
import { canEditShops, saveShopEdit, type ShopEdit } from '@/lib/shopEdits';
import { CloseButton } from './ui';

/** Rätta en butik eller lägg till en ny. Sparas i den gemensamma databasen, så alla ser det. */
export function ShopForm({ shop, center, onCancel, onSaved }: { shop: Shop | null; center: { lat: number; lon: number }; onCancel: () => void; onSaved: (e: ShopEdit, name: string) => void }) {
  const [v, setV] = useState({
    name: shop?.name ?? '',
    address: shop?.address ?? '',
    city: shop?.city ?? '',
    hours: shop?.hours ?? '',
    website: shop?.website ?? '',
    phone: shop?.phone ?? '',
    vinyl: shop?.vinyl ?? true,
    closed: false,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));
  const loggedIn = canEditShops();

  const save = async () => {
    if (busy) return;
    if (!v.name.trim()) return setErr('Skriv butikens namn.');
    const pos = shop ? { lat: shop.lat, lon: shop.lon } : center;
    if (pos.lat < 54 || pos.lat > 70 || pos.lon < 10 || pos.lon > 25) return setErr('Flytta kartan så att korset står där butiken ligger i Sverige.');
    setBusy(true);
    setErr(null);
    try {
      const e = await saveShopEdit(shop, { ...v, lat: pos.lat, lon: pos.lon });
      onSaved(e, v.name.trim());
    } catch (e) {
      setErr((e as Error)?.message || 'Det gick inte att spara just nu. Försök igen om en stund.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card shop-form">
      <div className="sheet-head">
        <h2>{shop ? 'Rätta butik' : 'Lägg till butik'}</h2>
        <CloseButton label="Avbryt" onClick={onCancel} />
      </div>
      {!loggedIn ? (
        <p className="status-box">För att lägga till eller rätta butiker behöver du vara inloggad. Logga in under Min profil, i rutan Automatisk säkerhetskopia, och kom sedan tillbaka hit.</p>
      ) : (
        <>
          {!shop && <p className="muted small">Flytta kartan så att det gröna korset står där butiken ligger. Fyll sedan i uppgifterna.</p>}
          <label className="erow">
            <span className="flabel">Namn</span>
            <input value={v.name} onChange={set('name')} placeholder="Butikens namn" maxLength={120} />
          </label>
          <label className="erow">
            <span className="flabel">Gatuadress</span>
            <input value={v.address} onChange={set('address')} placeholder="T.ex. Storgatan 12" maxLength={200} autoComplete="off" />
          </label>
          <label className="erow">
            <span className="flabel">Ort</span>
            <input value={v.city} onChange={set('city')} placeholder="T.ex. Jönköping" maxLength={80} />
          </label>
          <label className="erow">
            <span className="flabel">Öppettider</span>
            <textarea className="finput-area" value={v.hours} onChange={set('hours')} placeholder={'T.ex. Mån–fre 11–18\nLör 11–15'} rows={3} maxLength={300} />
          </label>
          <label className="erow">
            <span className="flabel">Webbplats</span>
            <input value={v.website} onChange={set('website')} placeholder="T.ex. butiken.se" inputMode="url" autoCapitalize="none" maxLength={300} />
          </label>
          <label className="erow">
            <span className="flabel">Telefon</span>
            <input value={v.phone} onChange={set('phone')} placeholder="T.ex. 036-12 34 56" inputMode="tel" maxLength={40} />
          </label>
          <label className="check-row">
            <input type="checkbox" checked={v.vinyl} onChange={set('vinyl')} /> Säljer vinyl eller begagnade skivor
          </label>
          {shop && (
            <label className="check-row">
              <input type="checkbox" checked={v.closed} onChange={set('closed')} /> Butiken har stängt för gott (tas bort från kartan)
            </label>
          )}
          {err && <p className="status-box">{err}</p>}
          <button type="button" className="btn btn-green wide" onClick={save}>
            {busy ? 'Sparar …' : 'Spara, så att alla ser det'}
          </button>
        </>
      )}
    </section>
  );
}
