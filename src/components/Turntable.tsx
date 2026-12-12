'use client';

/**
 * Skivspelare högst upp i hela appen: snurrande skiva, nålarm på skivan,
 * grönt sken och ljusreflex. Tonad så att texten går att läsa.
 * Rörs av --par vid scroll (animation 6). Allt står still vid "minskad rörelse".
 */
export function TurntableBg() {
  const grooves = Array.from({ length: 22 }, (_, i) => 162 - i * 4.6);
  const dots = Array.from({ length: 72 }, (_, i) => (i * 360) / 72);
  return (
    <div className="tt-bg" aria-hidden>
      <div className="tt-glow" />
      <svg viewBox="0 0 800 440" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="ttPlinth" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#202422" />
            <stop offset=".55" stopColor="#111312" />
            <stop offset="1" stopColor="#070807" />
          </linearGradient>
          <radialGradient id="ttLabel" cx="40%" cy="35%" r="75%">
            <stop offset="0" stopColor="#3ff083" />
            <stop offset=".6" stopColor="#1db954" />
            <stop offset="1" stopColor="#0c6b2f" />
          </radialGradient>
          <radialGradient id="ttVinyl" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#151515" />
            <stop offset=".75" stopColor="#090909" />
            <stop offset="1" stopColor="#030303" />
          </radialGradient>
          <linearGradient id="ttArm" x1="0" x2="1">
            <stop offset="0" stopColor="#8d968f" />
            <stop offset=".5" stopColor="#eef2ef" />
            <stop offset="1" stopColor="#9aa29c" />
          </linearGradient>
          <linearGradient id="ttSheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".45" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".16" />
            <stop offset=".55" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id="ttDisc">
            <circle cx="330" cy="235" r="170" />
          </clipPath>
        </defs>

        <rect x="30" y="24" width="740" height="420" rx="26" fill="url(#ttPlinth)" stroke="#2a302c" />
        <rect x="30" y="24" width="740" height="6" rx="3" fill="#ffffff10" />

        {/* Tallrik med stroboskopprickar */}
        <circle cx="330" cy="235" r="184" fill="#1a1d1b" stroke="#333a35" strokeWidth="3" />
        <g className="tt-spin">
          {dots.map((a) => (
            <rect key={a} x="328.5" y="53" width="3" height="7" fill="#5c655f" transform={`rotate(${a} 330 235)`} />
          ))}
        </g>

        {/* Skivan */}
        <g className="tt-spin">
          <circle cx="330" cy="235" r="170" fill="url(#ttVinyl)" />
          {grooves.map((r) => (
            <circle key={r} cx="330" cy="235" r={r} fill="none" stroke="#202322" strokeWidth=".9" />
          ))}
          <circle cx="330" cy="235" r="58" fill="url(#ttLabel)" />
          <circle cx="330" cy="235" r="58" fill="none" stroke="#0a5a27" strokeWidth="2" />
          <text x="330" y="222" textAnchor="middle" fontSize="12" fontWeight="800" letterSpacing="2" fill="#04230d" fontFamily="system-ui">VINYL</text>
          <text x="330" y="258" textAnchor="middle" fontSize="9" fill="#04230d" fontFamily="system-ui">33⅓ RPM · STEREO</text>
          <path d="M300 205 a42 42 0 0 1 30 -12" fill="none" stroke="#ffffff55" strokeWidth="3" strokeLinecap="round" />
        </g>
        {/* Ljusreflexen står still medan skivan snurrar */}
        <g clipPath="url(#ttDisc)">
          <rect className="tt-sheen" x="120" y="40" width="420" height="400" fill="url(#ttSheen)" />
          <path d="M210 150 A150 150 0 0 1 330 85" fill="none" stroke="#ffffff20" strokeWidth="14" strokeLinecap="round" />
          <path d="M450 320 A150 150 0 0 1 330 385" fill="none" stroke="#ffffff10" strokeWidth="10" strokeLinecap="round" />
        </g>
        <circle cx="330" cy="235" r="6" fill="#d9ded9" />

        {/* Nålarm, nålen ligger i spåret */}
        <circle cx="650" cy="105" r="38" fill="#191c1a" stroke="#3a403c" strokeWidth="3" />
        <circle cx="650" cy="105" r="16" fill="#68716b" />
        <rect x="684" y="70" width="34" height="22" rx="6" fill="#2a2f2c" />
        <g className="tt-arm">
          <path d="M650 105 L628 290 L480 352" fill="none" stroke="url(#ttArm)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="446" y="338" width="44" height="26" rx="5" transform="rotate(-22 468 351)" fill="#d6dbd7" />
          <circle cx="458" cy="360" r="3" fill="#1db954" />
        </g>

        {/* Reglage */}
        <circle cx="704" cy="380" r="18" fill="#191c1a" stroke="#1db954" strokeWidth="3" />
        <circle className="tt-led" cx="88" cy="392" r="6" fill="#1db954" />
        <text x="104" y="396" fontSize="11" fill="#7f8a82" fontFamily="system-ui">33</text>
        <text x="130" y="396" fontSize="11" fill="#4c544f" fontFamily="system-ui">45</text>
      </svg>
    </div>
  );
}
