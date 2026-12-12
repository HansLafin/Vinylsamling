'use client';

/** Tonad skivspelare högst upp i hela appen. Rörs av --par (parallax, animation 6). */
export function TurntableBg() {
  const grooves = Array.from({ length: 14 }, (_, i) => 150 - i * 7);
  return (
    <div className="tt-bg" aria-hidden>
      <svg viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="ttLight" cx="35%" cy="30%" r="80%">
            <stop offset="0" stopColor="#2a2f2b" />
            <stop offset="1" stopColor="#0b0c0b" />
          </radialGradient>
          <linearGradient id="ttArm" x1="0" x2="1">
            <stop offset="0" stopColor="#9aa29c" />
            <stop offset="1" stopColor="#d7ddd8" />
          </linearGradient>
        </defs>
        {/* Plinten */}
        <rect x="40" y="30" width="720" height="400" rx="22" fill="url(#ttLight)" stroke="#1f2420" />
        {/* Tallrik och skiva */}
        <circle cx="330" cy="230" r="172" fill="#111" stroke="#2c322e" strokeWidth="4" />
        <g className="tt-record">
          <circle cx="330" cy="230" r="160" fill="#060606" />
          {grooves.map((r) => (
            <circle key={r} cx="330" cy="230" r={r} fill="none" stroke="#1d1f1e" strokeWidth="1.2" />
          ))}
          <path d="M210 150 A150 150 0 0 1 330 80" fill="none" stroke="#ffffff22" strokeWidth="10" strokeLinecap="round" />
          <circle cx="330" cy="230" r="52" fill="#1db954" />
          <circle cx="330" cy="230" r="52" fill="none" stroke="#0f6b31" strokeWidth="3" />
          <text x="330" y="222" textAnchor="middle" fontSize="13" fontWeight="700" fill="#06290f" fontFamily="system-ui">VINYL</text>
          <text x="330" y="246" textAnchor="middle" fontSize="10" fill="#06290f" fontFamily="system-ui">33⅓</text>
          <circle cx="330" cy="230" r="5" fill="#ccc" />
        </g>
        {/* Nålarm */}
        <circle cx="640" cy="110" r="34" fill="#1a1d1b" stroke="#3a403c" strokeWidth="3" />
        <circle cx="640" cy="110" r="14" fill="#5a615c" />
        <path d="M640 110 L612 300 L520 345" fill="none" stroke="url(#ttArm)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="490" y="330" width="40" height="24" rx="4" transform="rotate(-25 510 342)" fill="#cfd5d0" />
        {/* Ratt och knappar */}
        <circle cx="700" cy="370" r="16" fill="#1a1d1b" stroke="#1db954" strokeWidth="3" />
        <rect x="80" y="378" width="54" height="16" rx="8" fill="#1db954" opacity=".7" />
      </svg>
    </div>
  );
}
