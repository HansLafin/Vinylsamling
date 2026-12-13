import type { AppData, Privacy, Release } from '@/lib/types';

// TESTDATA för förhandsvisningen. Hans skivor är exemplen från specifikationens
// avsnitt 16. Kalle och Lisa är påhittade vänner för att kunna testa jämförelsen.

const defaultPrivacy: Privacy = { shareOwned: true, shareWanted: true, shareValues: false, shareCondition: true };

const releases: Release[] = [
  { id: 'rel-actually', artist: 'Pet Shop Boys', title: 'Actually', catalogNo: '7469721', country: 'Europa', year: 1987, label: 'Parlophone', labelDesign: 'Svart Parlophone-etikett, silvertext', barcode: '077774697212',
    history: 'Pet Shop Boys andra studioalbum, med It’s a Sin och What Have I Done to Deserve This? med Dusty Springfield.' },
  { id: 'rel-nebraska-nl', artist: 'Bruce Springsteen', title: 'Nebraska', catalogNo: 'CBS 25100', country: 'Holland', year: 1982, label: 'CBS', labelDesign: 'Orange CBS-etikett',
    history: 'Inspelad hemma på en fyrkanalsbandspelare. Springsteen släppte demoinspelningarna nästan orörda.' },
  { id: 'rel-please-ca', artist: 'Pet Shop Boys', title: 'Please', catalogNo: 'PW-17193', country: 'Kanada', year: 1986, label: 'Manhattan Records', matrixB: null,
    history: 'Debutalbumet med West End Girls och Opportunities.' },
  { id: 'rel-tonars', artist: 'Noice', title: 'Tonårsdrömmar', catalogNo: 'SLP-2653', country: 'Sverige', year: 1979, label: 'Sonet', matrixB: 'LP 2653 B - CR',
    history: 'Noices debutalbum från 1979 som gjorde bandet till tonårsidoler.' },
  { id: 'rel-behaviour-eu', discogsReleaseId: 410101, discogsMasterId: 4301, artist: 'Pet Shop Boys', title: 'Behaviour', catalogNo: '068-79 4310 1', matrixA: '7943101-A1', matrixB: '7943101-B1', country: 'Europa', year: 1990, label: 'Parlophone',
    history: 'Producerad av Harold Faltermeyer, med analoga syntar. Being Boring blev en av gruppens mest älskade låtar.' },
  // Önskelista
  { id: 'rel-gybr', artist: 'Elton John', title: 'Goodbye Yellow Brick Road', year: 1973 },
  { id: 'rel-kissworld', artist: 'KISS', title: 'KISSWORLD: The Best of KISS', country: 'USA', year: 2021 },
  { id: 'rel-abbey-es', artist: 'The Beatles', title: 'Abbey Road', catalogNo: '1J 062-04.243', country: 'Spanien', year: 1969, label: 'Odeon' },
  { id: 'rel-chapman', artist: 'Tracy Chapman', title: 'Tracy Chapman', year: 1988 },
  // Vännernas egna pressningar
  { id: 'rel-behaviour-us', discogsReleaseId: 410202, discogsMasterId: 4301, artist: 'Pet Shop Boys', title: 'Behaviour', catalogNo: 'E1-93496', country: 'USA', year: 1990, label: 'EMI USA' },
  { id: 'rel-abbey-uk', artist: 'The Beatles', title: 'Abbey Road', catalogNo: 'PCS 7088', country: 'Storbritannien', year: 1969, label: 'Apple Records', labelDesign: 'Grönt äpple' },
  { id: 'rel-animals', artist: 'Pink Floyd', title: 'Animals', catalogNo: '7C 064-98434', country: 'Sverige', year: 1977, label: 'Harvest' },
  { id: 'rel-dsotm', artist: 'Pink Floyd', title: 'The Dark Side of the Moon', catalogNo: 'SHVL 804', country: 'Storbritannien', year: 1973, label: 'Harvest' },
  { id: 'rel-arrival', artist: 'ABBA', title: 'Arrival', catalogNo: 'POLS 272', country: 'Sverige', year: 1976, label: 'Polar' },
  { id: 'rel-joyride', artist: 'Roxette', title: 'Joyride', catalogNo: '7960481', year: 1991, label: 'EMI', barcode: '077779604814' },
  { id: 'rel-ljuva', artist: 'Noice', title: 'Det ljuva livet', catalogNo: 'SLP-2659', country: 'Sverige', year: 1981, label: 'Sonet' },
  { id: 'rel-born', artist: 'Bruce Springsteen', title: 'Born to Run', catalogNo: 'CBS 69170', country: 'Holland', year: 1975, label: 'CBS' },
];

const d = (daysAgo: number) => new Date(Date.UTC(2026, 11, 12) - daysAgo * 864e5).toISOString();

export function createTestData(): AppData {
  return {
    version: 1,
    meId: 'hans',
    profiles: [
      { id: 'hans', name: 'Hans', bio: 'Samlar vinyl-LP sedan 70-talet.', hometown: 'Jönköping', favoriteRecordId: 'h-nebraska', role: 'admin', color: '#1db954', privacy: { ...defaultPrivacy } },
      { id: 'kalle', name: 'Kalle', bio: 'Brittisk rock och originalpressningar.', hometown: 'Huskvarna', favoriteRecordId: 'k-abbey', role: 'member', color: '#e0a526', privacy: { ...defaultPrivacy }, lastSeenByMe: d(10) },
      { id: 'lisa', name: 'Lisa', bio: 'Synthpop och svenskt 80-tal.', hometown: 'Göteborg', favoriteRecordId: 'l-arrival', role: 'member', color: '#d9576f', privacy: { ...defaultPrivacy, shareValues: true }, lastSeenByMe: d(1) },
    ],
    releases,
    records: [
      { id: 'h-actually', ownerId: 'hans', releaseId: 'rel-actually', status: 'owned', condition: 'bra', conditionNote: 'Endel knaster', overrides: {}, hiddenFromFriends: false, createdAt: d(60) },
      { id: 'h-nebraska', ownerId: 'hans', releaseId: 'rel-nebraska-nl', status: 'owned', condition: 'daligt', conditionNote: 'Knastrig', overrides: {}, hiddenFromFriends: false, createdAt: d(58) },
      { id: 'h-please', ownerId: 'hans', releaseId: 'rel-please-ca', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(40) },
      { id: 'h-tonars', ownerId: 'hans', releaseId: 'rel-tonars', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(30) },
      { id: 'h-behaviour', ownerId: 'hans', releaseId: 'rel-behaviour-eu', status: 'owned', condition: 'bra', conditionNote: 'Lite knaster, ex första låt. Annars ok', overrides: {}, hiddenFromFriends: false, createdAt: d(20) },
      { id: 'h-gybr', ownerId: 'hans', releaseId: 'rel-gybr', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(25) },
      { id: 'h-kissworld', ownerId: 'hans', releaseId: 'rel-kissworld', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(22) },
      { id: 'h-abbey', ownerId: 'hans', releaseId: 'rel-abbey-es', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(15) },
      { id: 'h-chapman', ownerId: 'hans', releaseId: 'rel-chapman', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(12) },
      // Kalle
      { id: 'k-nebraska', ownerId: 'kalle', releaseId: 'rel-nebraska-nl', status: 'owned', condition: 'mycket_bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(90) },
      { id: 'k-behaviour', ownerId: 'kalle', releaseId: 'rel-behaviour-us', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(80) },
      { id: 'k-abbey', ownerId: 'kalle', releaseId: 'rel-abbey-uk', status: 'owned', condition: 'mycket_bra', conditionNote: 'Första pressningen', overrides: {}, hiddenFromFriends: false, createdAt: d(70) },
      { id: 'k-animals', ownerId: 'kalle', releaseId: 'rel-animals', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(3) },
      { id: 'k-dsotm', ownerId: 'kalle', releaseId: 'rel-dsotm', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(2) },
      { id: 'k-born', ownerId: 'kalle', releaseId: 'rel-born', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: true, createdAt: d(50) },
      { id: 'k-tonars-w', ownerId: 'kalle', releaseId: 'rel-tonars', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(40) },
      // Lisa
      { id: 'l-actually', ownerId: 'lisa', releaseId: 'rel-actually', status: 'owned', condition: 'mycket_bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(100) },
      { id: 'l-arrival', ownerId: 'lisa', releaseId: 'rel-arrival', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(95) },
      { id: 'l-joyride', ownerId: 'lisa', releaseId: 'rel-joyride', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(85) },
      { id: 'l-gybr', ownerId: 'lisa', releaseId: 'rel-gybr', status: 'owned', condition: 'bra', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(60) },
      { id: 'l-please-w', ownerId: 'lisa', releaseId: 'rel-please-ca', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(30) },
      { id: 'l-ljuva-w', ownerId: 'lisa', releaseId: 'rel-ljuva', status: 'wanted', condition: 'inte_bedomt', conditionNote: '', overrides: {}, hiddenFromFriends: false, createdAt: d(20) },
    ],
    valuations: [
      ['rel-actually', 130], ['rel-nebraska-nl', 220], ['rel-please-ca', 173], ['rel-tonars', 166], ['rel-behaviour-eu', 169],
      ['rel-gybr', 203], ['rel-behaviour-us', 150], ['rel-abbey-uk', 1450], ['rel-animals', 305], ['rel-dsotm', 640],
      ['rel-arrival', 140], ['rel-joyride', 198], ['rel-born', 180],
    ].map(([releaseId, valueSek]) => ({
      releaseId: releaseId as string,
      valueSek: valueSek as number,
      preliminary: false,
      period: releaseId === 'rel-nebraska-nl' ? 'mars–december 2026' : 'november–december 2026',
      basis: 'Testdata. Riktig värdering från Discogs och Tradera kopplas in i steg 6.',
      checkedAt: d(5),
    })),
    priceHistory: [
      { releaseId: 'rel-nebraska-nl', date: '2026-03-14', valueSek: 195, source: 'Testdata' },
      { releaseId: 'rel-nebraska-nl', date: '2026-07-02', valueSek: 210, source: 'Testdata' },
      { releaseId: 'rel-nebraska-nl', date: '2026-12-07', valueSek: 220, source: 'Testdata' },
      { releaseId: 'rel-behaviour-eu', date: '2026-11-16', valueSek: 160, source: 'Testdata' },
      { releaseId: 'rel-behaviour-eu', date: '2026-12-07', valueSek: 169, source: 'Testdata' },
      { releaseId: 'rel-tonars', date: '2026-11-23', valueSek: 166, source: 'Testdata' },
    ],
    invites: [],
    settings: {},
  };
}

/**
 * Hans skivor från specifikationens avsnitt 16, för engångslänken ?start=exempel.
 * Bara hans egna skivor, utan påhittade värden eller vänner.
 */
export function hansStart(): AppData {
  const t = createTestData();
  const records = t.records.filter((r) => r.ownerId === 'hans').map((r) => ({ ...r, ownerId: 'me', createdAt: new Date().toISOString() }));
  const ids = new Set(records.map((r) => r.releaseId));
  return {
    version: 2,
    meId: 'me',
    profiles: [{ ...t.profiles[0], id: 'me', favoriteRecordId: 'h-nebraska' }],
    releases: t.releases.filter((r) => ids.has(r.id)).map((r) => ({ ...r, discogsReleaseId: null, discogsMasterId: null })),
    records,
    valuations: [],
    priceHistory: [],
    invites: [],
    settings: {},
  };
}

/** Några exempelskivor för en ny användare. Behåller användarens egen profil och inställningar. */
export function exampleStart(current: AppData): AppData {
  const h = hansStart();
  return {
    ...h,
    meId: current.meId,
    profiles: current.profiles.map((p) => ({ ...p, favoriteRecordId: null })),
    records: h.records.map((r) => ({ ...r, ownerId: current.meId, conditionNote: '' })),
    settings: current.settings ?? {},
  };
}
