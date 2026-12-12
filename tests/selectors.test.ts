import { describe, expect, it } from 'vitest';
import { createTestData } from '../src/data/testdata';
import { compare, friendsWith, visibleRecords } from '../src/lib/selectors';

describe('integritet (samma regler ska finnas i databasens RLS)', () => {
  it('dold skiva syns inte för vänner men för ägaren', () => {
    const d = createTestData();
    expect(visibleRecords(d, 'hans', 'kalle').some((v) => v.record.id === 'k-born')).toBe(false);
    expect(visibleRecords(d, 'kalle', 'kalle').some((v) => v.record.id === 'k-born')).toBe(true);
  });
  it('värden döljs som standard, visas om vännen delar', () => {
    const d = createTestData();
    expect(visibleRecords(d, 'hans', 'kalle').every((v) => v.valuation === null)).toBe(true);
    expect(visibleRecords(d, 'hans', 'lisa').some((v) => v.valuation !== null)).toBe(true);
  });
  it('ej delad önskelista syns inte', () => {
    const d = createTestData();
    d.profiles.find((p) => p.id === 'kalle')!.privacy.shareWanted = false;
    expect(visibleRecords(d, 'hans', 'kalle', 'wanted')).toHaveLength(0);
  });
  it('dolt skick ersätts med Inte bedömt', () => {
    const d = createTestData();
    d.profiles.find((p) => p.id === 'lisa')!.privacy.shareCondition = false;
    expect(visibleRecords(d, 'hans', 'lisa').every((v) => v.record.condition === 'inte_bedomt' && !v.record.conditionNote)).toBe(true);
  });
});

describe('Jämför med mig (Hans och Kalle)', () => {
  const r = compare(createTestData(), 'hans', 'kalle');
  const ids = (k: keyof typeof r) => r[k].map((m) => m.view.record.id).sort();
  it('Båda har', () => {
    expect(ids('both')).toEqual(['h-behaviour', 'h-nebraska']);
    expect(r.both.find((m) => m.view.record.id === 'h-nebraska')!.level).toBe('same_pressing');
    expect(r.both.find((m) => m.view.record.id === 'h-behaviour')!.level).toBe('other_pressing');
  });
  it('Bara jag', () => expect(ids('onlyMe')).toEqual(['h-actually', 'h-please', 'h-tonars']));
  it('Bara Kalle (dold skiva räknas inte)', () => expect(ids('onlyFriend')).toEqual(['k-abbey', 'k-animals', 'k-dsotm']));
  it('Kalle har från min önskelista', () => {
    expect(ids('friendHasMyWant')).toEqual(['k-abbey']);
    expect(r.friendHasMyWant[0].level).toBe('other_pressing');
  });
  it('Jag har från Kalles önskelista', () => {
    expect(ids('iHaveFriendsWant')).toEqual(['h-tonars']);
    expect(r.iHaveFriendsWant[0].level).toBe('same_pressing');
  });
});

describe('Hos vänner', () => {
  it('Actually finns hos Lisa i samma pressning', () => {
    const d = createTestData();
    const v = visibleRecords(d, 'hans', 'hans').find((x) => x.record.id === 'h-actually')!;
    const hits = friendsWith(d, 'hans', v);
    expect(hits.map((h) => [h.view.record.ownerId, h.level])).toEqual([['lisa', 'same_pressing']]);
  });
});
