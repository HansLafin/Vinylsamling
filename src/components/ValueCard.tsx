'use client';
import { useState } from 'react';
import { PREVIEW, useStore } from '@/lib/store';
import { formatDate, formatSek } from '@/lib/selectors';
import { DiscogsError, findRelease, getPrices, toSek, type DiscogsCandidate, type DiscogsPrices } from '@/lib/discogs';
import type { RecordView } from '@/lib/types';
import { Info } from './ui';
import { useStack } from './stack';

// Värde och pris. Appen hittar aldrig på priser: antingen sätter man värdet själv,
// eller så hämtas aktuella priser från Discogs med ens egen nyckel.

const f = (u: string, i?: RequestInit) => fetch(u, i);

export function ValueCard({ view }: { view: RecordView }) {
  const { data, dispatch } = useStore();
  const { push } = useStack();
  const token = data.settings?.discogsToken;
  const rel = view.release;
  const [own, setOwn] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cands, setCands] = useState<DiscogsCandidate[] | null>(null);
  const [prices, setPrices] = useState<(DiscogsPrices & { lowestSek: number | null; suggestionSek: number | null; rateDate: string | null }) | null>(null);

  const fail = (e: unknown) => setErr(e instanceof DiscogsError ? e.message : 'Discogs svarade inte just nu. Försök igen senare.');

  const search = async () => {
    if (!token) return;
    setBusy('Letar efter pressningen på Discogs …');
    setErr(null);
    try {
      const list = await findRelease(f, token, rel);
      if (!list.length) setErr('Hittade ingen vinylpressning på Discogs. Kontrollera artist, titel och katalognummer under Ändra uppgifter.');
      else if (list.length === 1) {
        dispatch({ type: 'setReleaseInfo', releaseId: rel.id, patch: { discogsReleaseId: list[0].id } });
        await fetchPrices(list[0].id);
      } else setCands(list);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const fetchPrices = async (id: number) => {
    if (!token) return;
    setBusy('Hämtar priser från Discogs …');
    setErr(null);
    try {
      const p = await getPrices(f, token, id, view.record.condition);
      let lowestSek: number | null = null;
      let suggestionSek: number | null = null;
      let rateDate: string | null = null;
      if (p.lowest) lowestSek = (await toSek(f, p.lowest.value, p.lowest.currency)).sek;
      if (p.suggestion) {
        const c = await toSek(f, p.suggestion.value, p.suggestion.currency);
        suggestionSek = c.sek;
        rateDate = c.rateDate;
      }
      setPrices({ ...p, lowestSek, suggestionSek, rateDate });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const saveOwn = () => {
    const n = Number(own.replace(/\s/g, '').replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return setErr('Skriv ett belopp i kronor, till exempel 250.');
    dispatch({ type: 'setValue', releaseId: rel.id, valueSek: n, basis: 'Eget värde.', source: 'Eget' });
    setOwn('');
    setErr(null);
  };

  const v = view.valuation;
  const q = encodeURIComponent(`${rel.artist} ${rel.title}`);
  // Med katalognummer hittar Discogs och eBay exakt rätt utgåva.
  const qx = encodeURIComponent([rel.artist, rel.title, rel.catalogNo].filter(Boolean).join(' '));

  return (
    <section className="card">
      <h2>
        Värde &amp; pris <Info text="Appen hittar aldrig på priser. Värdet är antingen det du själv skriver in, eller ett prisförslag från Discogs som du väljer att använda. Prishistoriken sparas i telefonen varje gång värdet ändras." />
      </h2>
      {v ? (
        <>
          <div className="frow">
            <span className="flabel">
              Mitt värde <Info text={`${v.basis} Satt ${formatDate(v.checkedAt.slice(0, 10))}.`} />
            </span>
            <span className="fval strong">{formatSek(v.valueSek)}</span>
          </div>
          {view.history.length > 0 && (
            <ul className="history">
              {view.history.map((p) => (
                <li key={p.date}>
                  <span>{formatDate(p.date)}</span>
                  <span>
                    {formatSek(p.valueSek)} <span className="muted small">{p.source}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className="frow">
          <span className="flabel">Mitt värde</span>
          <span className="fval missing">Saknas</span>
        </div>
      )}

      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          saveOwn();
        }}
      >
        <input inputMode="decimal" placeholder={v ? 'Nytt värde i kr' : 'Skriv värde i kr'} value={own} onChange={(e) => setOwn(e.target.value)} aria-label="Eget värde i kronor" />
        <button type="submit" className="btn btn-dark" disabled={!own.trim()}>
          Spara
        </button>
      </form>

      {PREVIEW ? null : !token ? (
        <p className="muted small">
          Vill du hämta aktuella priser? Lägg in en gratis Discogs-nyckel under{' '}
          <button type="button" className="textlink inline" onClick={() => push({ kind: 'profile' })}>
            Min profil
          </button>
          .
        </p>
      ) : (
        <div className="discogs">
          {!rel.discogsReleaseId ? (
            <button type="button" className="btn btn-green wide" disabled={!!busy} onClick={search}>
              Hämta pris från Discogs
            </button>
          ) : (
            <div className="row-btns">
              <button type="button" className="btn btn-green" disabled={!!busy} onClick={() => fetchPrices(rel.discogsReleaseId!)}>
                {prices ? 'Hämta igen' : 'Hämta pris från Discogs'}
              </button>
              <button type="button" className="btn btn-dark btn-sm" disabled={!!busy} onClick={() => { dispatch({ type: 'setReleaseInfo', releaseId: rel.id, patch: { discogsReleaseId: null } }); setPrices(null); }}>
                Fel pressning?
              </button>
            </div>
          )}
          {cands && (
            <>
              <p className="muted small">Flera pressningar hittades. Välj den som stämmer med etiketten.</p>
              <ul className="slist">
                {cands.map((c) => (
                  <li key={c.id} className="srow">
                    <button
                      type="button"
                      className="srow-main"
                      onClick={() => {
                        dispatch({ type: 'setReleaseInfo', releaseId: rel.id, patch: { discogsReleaseId: c.id } });
                        setCands(null);
                        fetchPrices(c.id);
                      }}
                    >
                      <span className="stext">
                        <b>{c.title}</b>
                        <span className="muted small">{[c.year, c.country, c.label, c.catno, c.format].filter(Boolean).join(' · ')}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {prices && (
            <div className="prices">
              {prices.suggestionSek !== null && prices.suggestion && (
                <div className="frow">
                  <span className="flabel">
                    Discogs prisförslag <Info text={`För skick ${prices.suggestion.condition}. Bygger på Discogs försäljningar. ${prices.rateDate ? `Omräknat till kronor med ECB-kurs ${prices.rateDate}.` : ''}`} />
                  </span>
                  <span className="fval strong">{formatSek(Math.round(prices.suggestionSek))}</span>
                </div>
              )}
              <div className="frow">
                <span className="flabel">Lägsta pris till salu nu</span>
                <span className="fval">{prices.lowestSek !== null ? formatSek(Math.round(prices.lowestSek)) : 'Ingen till salu'}</span>
              </div>
              <div className="frow sub">
                <span className="flabel">Till salu på Discogs</span>
                <span className="fval">{prices.forSale ?? 0} st</span>
              </div>
              <p className="muted small">
                Hämtat {new Date(prices.fetchedAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}.{' '}
                <a href={prices.url} target="_blank" rel="noreferrer">
                  Data provided by Discogs
                </a>
              </p>
              {prices.suggestionSek !== null && prices.suggestion && (
                <button
                  type="button"
                  className="btn btn-dark wide"
                  onClick={() =>
                    dispatch({
                      type: 'setValue',
                      releaseId: rel.id,
                      valueSek: prices.suggestionSek!,
                      basis: `Discogs prisförslag för skick ${prices.suggestion!.condition}, hämtat ${prices.fetchedAt.slice(0, 10)}.`,
                      source: 'Discogs prisförslag',
                    })
                  }
                >
                  Använd prisförslaget som mitt värde
                </button>
              )}
              {prices.suggestion === null && (
                <p className="muted small">Prisförslag saknas. Discogs ger prisförslag först när säljarinställningarna är ifyllda på ditt Discogs-konto.</p>
              )}
            </div>
          )}
        </div>
      )}
      {busy && <p className="status-box">{busy}</p>}
      {err && <p className="status-box">{err}</p>}
      <h3 className="small-head">
        Jämför priser själv <Info text="Discogs har störst utbud av vinyl i världen och visar priser för exakt utgåva. Tradera och Blocket visar vad som säljs i Sverige just nu. eBay visar vad skivan faktiskt sålts för. Länkarna öppnar sökningar, appen läser inte av sidorna." />
      </h3>
      <div className="chips">
        <a className="chip" href={rel.discogsReleaseId ? `https://www.discogs.com/sell/release/${rel.discogsReleaseId}?currency=SEK` : `https://www.discogs.com/search/?q=${qx}&type=release&format_exact=Vinyl`} target="_blank" rel="noreferrer">
          Discogs ↗
        </a>
        <a className="chip" href={`https://www.tradera.com/search?q=${q}%20vinyl`} target="_blank" rel="noreferrer">
          Tradera ↗
        </a>
        <a className="chip" href={`https://www.ebay.com/sch/i.html?_nkw=${qx}%20vinyl&LH_Sold=1&LH_Complete=1`} target="_blank" rel="noreferrer">
          eBay sålda ↗
        </a>
        <a className="chip" href={`https://www.blocket.se/recommerce/forsale/search?q=${q}%20vinyl`} target="_blank" rel="noreferrer">
          Blocket ↗
        </a>
      </div>
    </section>
  );
}
