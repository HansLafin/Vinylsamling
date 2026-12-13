'use client';
// Statistik över samlingen: värde över tid, vanligaste artister och årtionden. Enkla staplar, inga påhittade siffror.
import { useMemo } from 'react';
import { useStore } from '@/lib/store';
import { formatSek, visibleRecords } from '@/lib/selectors';
import { CloseButton, Info } from './ui';
import { useStack } from './stack';

function Bars({ rows, fmt }: { rows: { label: string; n: number }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${Math.max(3, (r.n / max) * 100)}%` }} />
          </span>
          <span className="bar-n">{fmt ? fmt(r.n) : r.n}</span>
        </li>
      ))}
    </ul>
  );
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

export function StatsView() {
  const { data, me } = useStore();
  const { pop } = useStack();
  const owned = useMemo(() => visibleRecords(data, me.id, me.id, 'owned'), [data, me.id]);
  const wanted = useMemo(() => visibleRecords(data, me.id, me.id, 'wanted').length, [data, me.id]);

  const stats = useMemo(() => {
    const valued = owned.filter((v) => v.valuation);
    const total = valued.reduce((n, v) => n + v.valuation!.valueSek, 0);

    // Värde över tid: för varje månad summan av varje skivas senast kända värde fram till dess.
    const points = owned.flatMap((v) => v.history.map((p) => ({ id: v.record.id, month: p.date.slice(0, 7), value: p.valueSek })));
    const months = [...new Set(points.map((p) => p.month))].sort().slice(-12);
    const timeline = months.map((m) => {
      const latest = new Map<string, number>();
      for (const p of [...points].sort((a, b) => a.month.localeCompare(b.month))) if (p.month <= m) latest.set(p.id, p.value);
      const [y, mm] = m.split('-');
      return { label: `${MONTHS[Number(mm) - 1] ?? mm} ${y}`, n: [...latest.values()].reduce((a, b) => a + b, 0) };
    });

    const count = (key: (v: (typeof owned)[number]) => string | null) => {
      const m = new Map<string, number>();
      for (const v of owned) {
        const k = key(v);
        if (k) m.set(k, (m.get(k) ?? 0) + 1);
      }
      return m;
    };
    const artists = [...count((v) => v.release.artist?.trim() || null)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'sv')).slice(0, 8).map(([label, n]) => ({ label, n }));
    const decades = [...count((v) => (v.release.year ? `${Math.floor(v.release.year / 10) * 10}-talet` : null))].sort((a, b) => a[0].localeCompare(b[0])).map(([label, n]) => ({ label, n }));
    return { valued: valued.length, total, timeline, artists, decades };
  }, [owned]);

  return (
    <div className="page detail">
      <div className="detail-top">
        <h1 className="edit-title">Statistik</h1>
        <CloseButton onClick={pop} />
      </div>

      <section className="card stat-tiles">
        <div>
          <b>{owned.length}</b>
          <span className="muted small">skivor i samlingen</span>
        </div>
        <div>
          <b>{wanted}</b>
          <span className="muted small">på önskelistan</span>
        </div>
        <div>
          <b>{stats.valued ? formatSek(stats.total) : '–'}</b>
          <span className="muted small">{stats.valued ? `värde för ${stats.valued} av ${owned.length} skivor` : 'inga värden satta än'}</span>
        </div>
      </section>

      <section className="card">
        <h2>
          Värde över tid <Info text="Summan av skivornas värden, månad för månad. Bara värden du själv satt eller valt att spara räknas. Appen hittar aldrig på priser." />
        </h2>
        {stats.timeline.length ? <Bars rows={stats.timeline} fmt={formatSek} /> : <p className="muted small">Sätt ett värde på några skivor, så syns utvecklingen här.</p>}
      </section>

      <section className="card">
        <h2>Vanligaste artister</h2>
        {stats.artists.length ? <Bars rows={stats.artists} /> : <p className="muted small">Inga skivor än.</p>}
      </section>

      <section className="card">
        <h2>Årtionden</h2>
        {stats.decades.length ? <Bars rows={stats.decades} /> : <p className="muted small">Inga skivor med utgivningsår än.</p>}
      </section>
    </div>
  );
}
