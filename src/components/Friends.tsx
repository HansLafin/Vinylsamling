'use client';
import { useEffect, useMemo, useState } from 'react';
import { uid, useStore } from '@/lib/store';
import { signOut } from '@/lib/auth';
import { deleteMyAccount, exportMyData } from '@/lib/account';
import { compare, isNewForMe, profileById, visibleRecords, type CompareKey } from '@/lib/selectors';
import { sortList } from '@/lib/filters';
import type { Privacy } from '@/lib/types';
import { Avatar, CloseButton, Confirm, Cover, Info, Segmented } from './ui';
import { Gallery } from './Gallery';
import { useStack } from './stack';

export function FriendPage({ friendId }: { friendId: string }) {
  const { data, me, dispatch } = useStore();
  const { push, pop } = useStack();
  const friend = profileById(data, friendId);
  // Kom ihåg vad som var nytt när sidan öppnades, markera sedan som sett.
  const [seenBefore] = useState(() => friend?.lastSeenByMe ?? null);
  useEffect(() => {
    dispatch({ type: 'markSeen', friendId });
    // Bara en gång per öppnad vänsida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendId]);
  const [seg, setSeg] = useState<'owned' | 'wanted'>('owned');

  const list = useMemo(() => (friend ? visibleRecords(data, me.id, friendId, seg) : []), [data, me.id, friendId, seg, friend]);
  if (!friend) {
    return (
      <div className="page">
        <div className="detail-top"><CloseButton onClick={pop} /></div>
        <p className="empty">Vännen finns inte längre i appen.</p>
      </div>
    );
  }
  const isNew = (createdAt: string) => isNewForMe({ ...friend, lastSeenByMe: seenBefore }, { createdAt } as never);
  const sorted = sortList(list, 'artist');
  const items = [...sorted.filter((v) => isNew(v.record.createdAt)), ...sorted.filter((v) => !isNew(v.record.createdAt))].map((view) => ({ view, isNew: isNew(view.record.createdAt) }));
  const fav = friend.favoriteRecordId ? visibleRecords(data, me.id, friendId).find((v) => v.record.id === friend.favoriteRecordId) : undefined;
  const segs = [
    ...(friend.privacy.shareOwned ? [{ value: 'owned' as const, label: 'Äger' }] : []),
    ...(friend.privacy.shareWanted ? [{ value: 'wanted' as const, label: 'Önskelista' }] : []),
  ];

  return (
    <div className="page">
      <div className="detail-top">
        <CloseButton onClick={pop} />
      </div>
      <header className="prof-head">
        <Avatar profile={friend} size={72} />
        <div>
          <h1>{friend.name}</h1>
          {friend.bio && <p className="bio">{friend.bio}</p>}
          {friend.hometown && <p className="muted">{friend.hometown}</p>}
        </div>
      </header>
      {fav && (
        <button type="button" className="fav press" onClick={() => push({ kind: 'record', recordId: fav.record.id })}>
          <Cover release={fav.release} size={56} />
          <span>
            <small>Favoritskiva</small>
            <b>{fav.release.artist}</b> – {fav.release.title}
          </span>
        </button>
      )}
      <button type="button" className="btn btn-green wide" onClick={() => push({ kind: 'compare', friendId })}>
        Jämför med mig
      </button>
      {segs.length > 0 ? (
        <>
          {segs.length > 1 && <Segmented label={`${friend.name}s samling`} value={seg} onChange={setSeg} options={segs} />}
          <Gallery items={items} onOpen={(v) => push({ kind: 'record', recordId: v.record.id })} empty={seg === 'owned' ? 'Inga skivor ännu.' : 'Önskelistan är tom.'} />
        </>
      ) : (
        <p className="empty">{friend.name} delar inte sin samling.</p>
      )}
    </div>
  );
}

export function ComparePanel({ friendId }: { friendId: string }) {
  const { data, me } = useStore();
  const { push, pop } = useStack();
  const friend = profileById(data, friendId);
  const [key, setKey] = useState<CompareKey>('both');
  const res = useMemo(() => compare(data, me.id, friendId), [data, me.id, friendId]);
  if (!friend) return null;
  const n = friend.name;
  const opts: { value: CompareKey; label: string }[] = [
    { value: 'both', label: 'Båda har' },
    { value: 'onlyMe', label: 'Bara jag' },
    { value: 'onlyFriend', label: `Bara ${n}` },
    { value: 'friendHasMyWant', label: `${n} har från min önskelista` },
    { value: 'iHaveFriendsWant', label: `Jag har från ${n}s önskelista` },
  ];
  const showTag = key === 'both' || key === 'friendHasMyWant' || key === 'iHaveFriendsWant';
  const items = sortList(res[key].map((m) => m.view), 'artist').map((view) => {
    const m = res[key].find((x) => x.view === view)!;
    return { view, tag: showTag ? (m.level === 'same_pressing' ? ('same' as const) : ('other' as const)) : undefined };
  });
  return (
    <div className="page">
      <div className="detail-top">
        <h1 className="edit-title">Jämför med {n}</h1>
        <CloseButton onClick={pop} />
      </div>
      <div className="chips compare-opts" role="tablist">
        {opts.map((o) => (
          <button key={o.value} type="button" role="tab" aria-selected={key === o.value} className={'chip' + (key === o.value ? ' on' : '')} onClick={() => setKey(o.value)}>
            {o.label} <b>{res[o.value].length}</b>
          </button>
        ))}
      </div>
      <Gallery items={items} onOpen={(v) => push({ kind: 'record', recordId: v.record.id })} empty="Inga skivor här." />
    </div>
  );
}

const PRIVACY_ROWS: { key: keyof Privacy; label: string }[] = [
  { key: 'shareOwned', label: 'Min samling (Äger)' },
  { key: 'shareWanted', label: 'Min önskelista' },
  { key: 'shareValues', label: 'Värden och totalt värde' },
  { key: 'shareCondition', label: 'Skick och skickkommentar' },
];

export function MyProfile() {
  const { data, me, dispatch, mode, createInvite } = useStore();
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const { pop, push } = useStack();
  const [confirm, setConfirm] = useState<{ text: string; yes: string; run: () => void } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const friends = data.profiles.filter((p) => p.id !== me.id);
  const owned = visibleRecords(data, me.id, me.id, 'owned');
  const now = Date.now();
  const activeInvites = data.invites.filter((i) => !i.revoked && !i.usedBy && Date.parse(i.validUntil) > now);
  const full = friends.length + activeInvites.length >= 5;

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setCopied('fail-' + id);
    }
  };

  return (
    <div className="page">
      <div className="detail-top">
        <h1 className="edit-title">Min profil</h1>
        <CloseButton onClick={pop} />
      </div>
      <section className="card">
        <div className="prof-head">
          <Avatar profile={me} size={64} ring />
          <div className="grow">
            <label className="erow">
              <span className="flabel">Namn</span>
              <input value={me.name} onChange={(e) => dispatch({ type: 'updateProfile', patch: { name: e.target.value } })} />
            </label>
          </div>
        </div>
        <label className="erow">
          <span className="flabel">Kort text</span>
          <input maxLength={60} value={me.bio} onChange={(e) => dispatch({ type: 'updateProfile', patch: { bio: e.target.value } })} />
        </label>
        <label className="erow">
          <span className="flabel">
            Hemort <Info text="Kartan i Butiker startar här." />
          </span>
          <input value={me.hometown} onChange={(e) => dispatch({ type: 'updateProfile', patch: { hometown: e.target.value } })} />
        </label>
        <label className="erow">
          <span className="flabel">Favoritskiva</span>
          <select value={me.favoriteRecordId ?? ''} onChange={(e) => dispatch({ type: 'updateProfile', patch: { favoriteRecordId: e.target.value || null } })}>
            <option value="">Ingen</option>
            {owned.map((v) => (
              <option key={v.record.id} value={v.record.id}>
                {v.release.artist} – {v.release.title}
              </option>
            ))}
          </select>
        </label>
      </section>

      <button type="button" className="btn btn-green wide" onClick={() => push({ kind: 'import' })}>
        Importera skivor
      </button>

      <section className="card">
        <h2>
          Vad vänner ser <Info text="Reglerna ska gälla i databasen, så att ingen kan läsa dolda uppgifter ens genom att anropa den direkt." />
        </h2>
        {PRIVACY_ROWS.map((row) => (
          <div key={row.key} className="frow">
            <span className="flabel">{row.label}</span>
            <button type="button" role="switch" aria-checked={me.privacy[row.key]} className={'toggle' + (me.privacy[row.key] ? ' on' : '')} onClick={() => dispatch({ type: 'updatePrivacy', patch: { [row.key]: !me.privacy[row.key] } })}>
              {me.privacy[row.key] ? 'Synlig' : 'Dold'}
            </button>
          </div>
        ))}
        <div className="frow">
          <span className="flabel">Mina foton</span>
          <span className="fval">Alltid privat</span>
        </div>
        <div className="frow">
          <span className="flabel">Enskild skiva</span>
          <span className="fval">Välj i Ändra uppgifter</span>
        </div>
      </section>

      {me.role === 'admin' && (
        <section className="card">
          <h2>Vänner</h2>
          {friends.map((p) => (
            <div key={p.id} className="frow">
              <button type="button" className="flabel friend-link" onClick={() => push({ kind: 'friend', friendId: p.id })}>
                <Avatar profile={p} size={26} /> {p.name}
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={() =>
                  setConfirm({
                    text: `Ta bort ${p.name}? Tillgången försvinner direkt och ${p.name}s skivor raderas. Låt ${p.name} exportera sin samling först.`,
                    yes: 'Ta bort vän',
                    run: () => dispatch({ type: 'removeFriend', friendId: p.id }),
                  })
                }
              >
                Ta bort
              </button>
            </div>
          ))}
          {activeInvites.map((i) => {
            const code = codes[i.id] || i.code;
            const link = code ? `${location.origin}${location.pathname}?inbjudan=${code}` : '';
            return (
              <div key={i.id} className="invite">
                <span className="muted">
                  Inbjudan, gäller till {new Date(i.validUntil).toLocaleDateString('sv-SE')}
                  {!link && ' · länken visades när den skapades'}
                </span>
                {link && <code>{link}</code>}
                <div className="row-btns">
                  {link && (
                    <button type="button" className="btn btn-green btn-sm" onClick={() => copy(link, i.id)}>
                      {copied === i.id ? 'Kopierad' : copied === 'fail-' + i.id ? 'Kunde inte kopiera, markera och kopiera texten' : 'Kopiera länk'}
                    </button>
                  )}
                  <button type="button" className="btn btn-dark btn-sm" onClick={() => dispatch({ type: 'revokeInvite', id: i.id })}>
                    Återkalla
                  </button>
                </div>
              </div>
            );
          })}
          <div className="row-btns">
            <button
              type="button"
              className="btn btn-green"
              disabled={full || busy}
              onClick={async () => {
                setBusy(true);
                setInviteError(null);
                try {
                  const inv = await createInvite();
                  setCodes((c) => ({ ...c, [inv.id]: inv.code }));
                } catch (e) {
                  setInviteError((e as Error).message || 'Kunde inte skapa inbjudan.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Bjud in vän
            </button>
            {inviteError && <p className="status-box">{inviteError}</p>}
            <Info text={full ? 'Max 5 vänner, räknat med väntande inbjudningar. Ta bort en vän eller återkalla en inbjudan för att bjuda in någon ny.' : 'Skapar en personlig länk som du skickar själv. Den gäller en person, en gång, i 7 dagar. Länken visas bara nu, så kopiera den direkt.'} />
          </div>
        </section>
      )}

      {mode === 'database' ? (
        <>
          <MyData isAdmin={me.role === 'admin'} />
          <section className="card">
            <button type="button" className="btn btn-dark wide" onClick={() => signOut()}>
              Logga ut
            </button>
          </section>
        </>
      ) : (
      <section className="card">
        <h2>Förhandsvisning</h2>
        <button
          type="button"
          className="btn btn-dark wide"
          onClick={() => setConfirm({ text: 'Återställ all testdata? Dina ändringar i förhandsvisningen försvinner.', yes: 'Återställ', run: () => dispatch({ type: 'reset' }) })}
        >
          Återställ testdata
        </button>
      </section>
      )}

      {confirm && (
        <Confirm
          text={confirm.text}
          yes={confirm.yes}
          onNo={() => setConfirm(null)}
          onYes={() => {
            confirm.run();
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}

function MyData({ isAdmin }: { isAdmin: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMsg(null);
    const e = await fn();
    setBusy(false);
    if (e) setMsg(e);
  };
  return (
    <section className="card">
      <h2>
        Min data <Info text="Exporten innehåller din profil och alla dina skivor, med dina egna uppgifter och värden. Den visar bara din egen data, aldrig vännernas." />
      </h2>
      <div className="row-btns">
        <button type="button" className="btn btn-dark" disabled={busy} onClick={() => run(() => exportMyData('csv'))}>
          Exportera skivor (CSV)
        </button>
        <button type="button" className="btn btn-dark" disabled={busy} onClick={() => run(() => exportMyData('json'))}>
          Exportera allt (JSON)
        </button>
      </div>
      {isAdmin ? (
        <p className="muted small">Du är administratör, så ditt konto kan inte raderas här. Det skyddar mot misstag.</p>
      ) : !asking ? (
        <button type="button" className="btn btn-danger-ghost wide" onClick={() => setAsking(true)}>
          Radera mitt konto
        </button>
      ) : (
        <div className="danger-box">
          <p>Allt raderas för alltid: dina skivor, din önskelista, foton och din profil. Exportera först om du vill spara något.</p>
          <label className="erow">
            <span className="flabel">Skriv RADERA för att bekräfta</span>
            <input value={typed} autoCapitalize="characters" onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="row-btns">
            <button type="button" className="btn btn-dark" onClick={() => { setAsking(false); setTyped(''); }}>
              Avbryt
            </button>
            <button type="button" className="btn btn-danger" disabled={busy || typed.trim().toUpperCase() !== 'RADERA'} onClick={() => run(deleteMyAccount)}>
              Radera för alltid
            </button>
          </div>
        </div>
      )}
      {busy && <p className="status-box">Arbetar …</p>}
      {msg && <p className="status-box">{msg}</p>}
    </section>
  );
}
