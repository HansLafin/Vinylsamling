// Datamodell som speglar tabellerna i bygg-promptens avsnitt 5.
// I förhandsvisningen ligger allt i webbläsaren; senare i Supabase.

export type Condition = 'mycket_bra' | 'bra' | 'daligt' | 'inte_bedomt';

/** Gemensam katalog per pressning (tabellen releases). */
export interface Release {
  id: string;
  discogsReleaseId?: number | null;
  discogsMasterId?: number | null;
  mbReleaseGroupId?: string | null;
  spotifyAlbumId?: string | null;
  artist: string;
  title: string;
  catalogNo?: string | null;
  matrixA?: string | null;
  matrixB?: string | null;
  country?: string | null;
  year?: number | null;
  label?: string | null;
  labelDesign?: string | null;
  barcode?: string | null;
  coverUrl?: string | null;
  history?: string | null;
  /** Musikstil, till exempel Pop eller Rock. Hämtas automatiskt, kan ändras. */
  genre?: string | null;
}

/** Värdering per release (tabellen valuations). */
export interface Valuation {
  releaseId: string;
  preliminary: boolean;
  valueSek: number;
  period: string;
  basis: string;
  checkedAt: string; // ISO-datum
}

export interface PricePoint {
  releaseId: string;
  date: string;
  valueSek: number;
  source: string;
}

/** Personens exemplar (tabellen records). */
export interface RecordItem {
  id: string;
  ownerId: string;
  releaseId: string;
  status: 'owned' | 'wanted';
  condition: Condition;
  conditionNote: string;
  /** Egna rättelser av fält på just detta exemplar. */
  overrides: Partial<Pick<Release, EditableField>>;
  hiddenFromFriends: boolean;
  createdAt: string;
  /** Ditt eget betyg på musiken. */
  myRating?: MyRating | null;
}

export type MyRating = 'mycket_bra' | 'bra' | 'dalig';
export const MY_RATING_LABEL: Record<MyRating, string> = { mycket_bra: 'Mycket bra', bra: 'Bra', dalig: 'Dålig' };

export interface Privacy {
  shareOwned: boolean;
  shareWanted: boolean;
  shareValues: boolean;
  shareCondition: boolean;
}

export interface Profile {
  id: string;
  name: string;
  bio: string;
  hometown: string;
  favoriteRecordId: string | null;
  role: 'admin' | 'member';
  color: string; // för profilbild i förhandsvisningen
  photo?: string | null; // egen profilbild, liten JPEG sparad i telefonen
  privacy: Privacy;
  lastSeenByMe?: string | null; // när jag senast tittade på vännens sida
}

export interface Invite {
  id: string;
  code: string;
  createdAt: string;
  validUntil: string;
  usedBy: string | null;
  revoked: boolean;
}

export type EditableField =
  | 'artist'
  | 'title'
  | 'catalogNo'
  | 'matrixA'
  | 'matrixB'
  | 'country'
  | 'year'
  | 'label'
  | 'labelDesign'
  | 'barcode'
  | 'genre';

/** En skiva sammansatt av exemplar + pressning + värde, så som vyerna visar den. */
export interface RecordView {
  record: RecordItem;
  release: Release; // med personens rättelser inlagda
  valuation: Valuation | null;
  history: PricePoint[];
}

export interface AppData {
  version: number;
  meId: string;
  profiles: Profile[];
  releases: Release[];
  records: RecordItem[];
  valuations: Valuation[];
  priceHistory: PricePoint[];
  invites: Invite[];
  settings?: Settings;
  /** Egna besök och betyg på butiker, nyckel = butikens id. Bara för dig. */
  shopVisits?: Record<string, ShopVisit>;
}

export interface ShopVisit {
  /** När du markerade butiken som besökt (ISO-datum). */
  visitedAt?: string;
  /** Ditt betyg, 1–5. */
  rating?: number;
  /** Din egen anteckning om butiken, högst 500 tecken. */
  note?: string;
}

/** Egna inställningar, sparade i telefonen. */
export interface Settings {
  /** Personlig Discogs-nyckel (Personal access token) för priser. Lämnar aldrig telefonen utom till Discogs. */
  discogsToken?: string;
  /** När den senaste säkerhetskopian gjordes. */
  lastBackupAt?: string;
  /** Tips du inte är intresserad av (artist|album). De visas aldrig igen. */
  dismissedTips?: string[];
  /** Artister du inte vill ha fler tips från (som de skrevs). */
  blockedTipArtists?: string[];
}
