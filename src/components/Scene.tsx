'use client';
// Svaga bakgrundsbilder i svart och grönt, en per vy, i samma stil som skivspelaren högst upp.
// Ligger fast längst ner i bild bakom innehållet och tar ingen plats. Inget rör sig.

const G = '#1db954';
const D = '#1a1e1b';
const L = '#2c332e';

function Record({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#0b0c0b" stroke={L} strokeWidth="2" />
      {Array.from({ length: 7 }, (_, i) => (
        <circle key={i} cx={cx} cy={cy} r={r - 8 - i * ((r * 0.55) / 7)} fill="none" stroke="#202522" strokeWidth="1.2" />
      ))}
      <circle cx={cx} cy={cy} r={r * 0.3} fill={G} opacity=".85" />
      <circle cx={cx} cy={cy} r={r * 0.05} fill="#0b0c0b" />
    </g>
  );
}

/** 1. Hylla med skivryggar (Samlingen). */
function Shelf() {
  const spines = [64, 70, 58, 72, 66, 61, 74, 69, 57, 71, 63, 68, 60, 73];
  return (
    <svg viewBox="0 0 360 200">
      {spines.map((h, i) => (
        <rect key={i} x={20 + i * 18} y={150 - h * 1.6} width="15" height={h * 1.6} rx="2" fill={i % 4 === 1 ? '#0f3d20' : i % 3 === 0 ? '#202622' : D} stroke={L} />
      ))}
      {spines.map((h, i) => (i % 4 === 1 ? <rect key={'l' + i} x={24 + i * 18} y={160 - h * 1.6} width="7" height="20" rx="1" fill={G} opacity=".7" /> : null))}
      <g transform="rotate(14 300 90)">
        <rect x="282" y="36" width="64" height="112" rx="3" fill="#161a17" stroke={G} strokeOpacity=".6" />
      </g>
      <rect x="6" y="150" width="348" height="12" rx="3" fill="#232925" stroke={L} />
      <rect x="18" y="162" width="10" height="30" fill="#1b201c" />
      <rect x="332" y="162" width="10" height="30" fill="#1b201c" />
    </svg>
  );
}

/** 2. Back med skivor i en skivbutik (Sök). */
function Crate() {
  return (
    <svg viewBox="0 0 360 200">
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`rotate(${-12 + i * 5} ${110 + i * 34} 140)`}>
          <rect x={70 + i * 34} y={40 + (i % 2) * 8} width="96" height="96" rx="3" fill={i === 2 ? '#0f3d20' : i % 2 ? '#1d221e' : D} stroke={i === 2 ? G : L} strokeOpacity={i === 2 ? 0.7 : 1} />
          {i === 2 && <circle cx={118 + i * 34} cy={88} r="22" fill="none" stroke={G} strokeOpacity=".6" strokeWidth="3" />}
        </g>
      ))}
      <path d="M40 112 L320 112 L304 196 L56 196 Z" fill="#141815" stroke={L} strokeWidth="2" />
      <rect x="140" y="140" width="80" height="24" rx="4" fill="none" stroke={G} strokeOpacity=".7" strokeWidth="2" />
      <text x="180" y="157" textAnchor="middle" fontSize="13" fontWeight="800" letterSpacing="3" fill={G} fillOpacity=".8" fontFamily="system-ui">VINYL</text>
    </svg>
  );
}

/** 3. Hög med skivor (Önskelista). */
function Stack() {
  return (
    <svg viewBox="0 0 360 200">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <rect key={i} x={86 + [0, 6, -4, 8, -2, 5, -6, 3][i]} y={176 - i * 15} width="188" height="15" rx="2" fill={i === 4 ? '#0f3d20' : i % 2 ? '#1d221e' : D} stroke={i === 4 ? G : L} strokeOpacity={i === 4 ? 0.7 : 1} />
      ))}
      <g transform="rotate(-7 180 40)">
        <rect x="96" y="20" width="168" height="44" rx="3" fill="#161a17" stroke={G} strokeOpacity=".6" />
        <circle cx="180" cy="42" r="13" fill={G} opacity=".7" />
      </g>
    </svg>
  );
}

/** 4. Hörlurar som ligger på en skiva (Tips). */
function Headphones() {
  return (
    <svg viewBox="0 0 360 200">
      <Record cx={200} cy={120} r={88} />
      <path d="M108 128 C108 40 292 40 292 128" fill="none" stroke="#2a312c" strokeWidth="14" strokeLinecap="round" />
      <path d="M108 128 C108 40 292 40 292 128" fill="none" stroke={G} strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" />
      <rect x="86" y="112" width="40" height="64" rx="16" fill="#161a17" stroke={G} strokeOpacity=".7" strokeWidth="2" />
      <rect x="274" y="112" width="40" height="64" rx="16" fill="#161a17" stroke={G} strokeOpacity=".7" strokeWidth="2" />
    </svg>
  );
}

/** 6. Nålarm som vilar på skivan (skivans sida). */
function Tonearm() {
  return (
    <svg viewBox="0 0 360 200">
      <Record cx={170} cy={150} r={120} />
      <circle cx="320" cy="40" r="22" fill="#161a17" stroke={L} strokeWidth="2" />
      <circle cx="320" cy="40" r="8" fill="#5c655f" />
      <path d="M320 40 L300 120 L232 160" fill="none" stroke="#9aa39c" strokeOpacity=".55" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="212" y="150" width="30" height="18" rx="4" transform="rotate(-32 227 159)" fill="#c9d0cb" fillOpacity=".55" />
      <circle cx="222" cy="166" r="3" fill={G} />
    </svg>
  );
}

const SCENES = { shelf: Shelf, crate: Crate, stack: Stack, headphones: Headphones, tonearm: Tonearm };
export type SceneKind = keyof typeof SCENES;

export function Scene({ kind }: { kind: SceneKind }) {
  const S = SCENES[kind];
  return (
    <div className={'scene scene-' + kind} aria-hidden>
      <S />
    </div>
  );
}
