'use client';
import { useEffect, useState } from 'react';

function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    setReduce(m.matches);
    const on = () => setReduce(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return reduce;
}

const CX = 520;
const CY = 175;

/** Rotation med SVG:s egen animation, som fungerar pålitligt i Safari på iPhone. */
function Spin({ dur }: { dur: string }) {
  return <animateTransform attributeName="transform" type="rotate" from={`0 ${CX} ${CY}`} to={`360 ${CX} ${CY}`} dur={dur} repeatCount="indefinite" />;
}

/**
 * Skivspelare högst upp i hela appen: snurrande skiva (33⅓ varv), nålarm i spåret,
 * grönt sken och ljusreflex. Skivan ligger till höger, där den inte skyms av profilraden.
 * Rörs av --par vid scroll (animation 6). Står still vid "minskad rörelse".
 */
export function TurntableBg() {
  const reduce = useReducedMotion();
  const grooves = Array.from({ length: 24 }, (_, i) => 168 - i * 4.4);
  const dots = Array.from({ length: 72 }, (_, i) => (i * 360) / 72);
  return (
    <div className="tt-bg" aria-hidden>
      <div className="tt-glow" />
      <svg viewBox="0 0 800 440" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="ttPlinth" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#262b28" />
            <stop offset=".55" stopColor="#141715" />
            <stop offset="1" stopColor="#0a0b0a" />
          </linearGradient>
          <radialGradient id="ttLabel" cx="40%" cy="35%" r="75%">
            <stop offset="0" style={{ stopColor: 'var(--acc-light)' }} />
            <stop offset=".6" style={{ stopColor: 'var(--green)' }} />
            <stop offset="1" style={{ stopColor: 'var(--acc-dark)' }} />
          </radialGradient>
          <radialGradient id="ttVinyl" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#1a1a1a" />
            <stop offset=".75" stopColor="#0b0b0b" />
            <stop offset="1" stopColor="#040404" />
          </radialGradient>
          <linearGradient id="ttArm" x1="0" x2="1">
            <stop offset="0" stopColor="#8d968f" />
            <stop offset=".5" stopColor="#f2f5f3" />
            <stop offset="1" stopColor="#9aa29c" />
          </linearGradient>
          <clipPath id="ttDisc">
            <circle cx={CX} cy={CY} r="175" />
          </clipPath>
        </defs>

        <rect x="20" y="20" width="760" height="430" rx="26" fill="url(#ttPlinth)" stroke="#2f3631" />
        <rect x="20" y="20" width="760" height="5" rx="2.5" fill="#ffffff14" />

        {/* Tallrik med stroboskopprickar */}
        <circle cx={CX} cy={CY} r="190" fill="#1c1f1d" stroke="#3a413c" strokeWidth="3" />
        <g>
          {!reduce && <Spin dur="1.8s" />}
          {dots.map((a) => (
            <rect key={a} x={CX - 1.5} y={CY - 188} width="3" height="8" fill="#6b756e" transform={`rotate(${a} ${CX} ${CY})`} />
          ))}
        </g>

        {/* Skivan */}
        <g>
          {!reduce && <Spin dur="1.8s" />}
          <circle cx={CX} cy={CY} r="175" fill="url(#ttVinyl)" />
          {grooves.map((r) => (
            <circle key={r} cx={CX} cy={CY} r={r} fill="none" stroke="#262928" strokeWidth=".9" />
          ))}
          <circle cx={CX} cy={CY} r="60" fill="url(#ttLabel)" />
          <circle cx={CX} cy={CY} r="60" fill="none" style={{ stroke: 'var(--acc-ring)' }} strokeWidth="2" />
          <text x={CX} y={CY - 16} textAnchor="middle" fontSize="13" fontWeight="800" letterSpacing="2" style={{ fill: 'var(--acc-text)' }} fontFamily="system-ui">VINYL</text>
          <text x={CX} y={CY + 30} textAnchor="middle" fontSize="9" style={{ fill: 'var(--acc-text)' }} fontFamily="system-ui">33⅓ RPM</text>
          <rect x={CX - 3} y={CY - 58} width="6" height="14" rx="3" fill="#ffffffcc" />
        </g>
        {/* Ljusreflexer som står still medan skivan snurrar */}
        <g clipPath="url(#ttDisc)">
          <path d={`M${CX - 125} ${CY - 75} A150 150 0 0 1 ${CX} ${CY - 150}`} fill="none" stroke="#ffffff2a" strokeWidth="16" strokeLinecap="round" />
          <path d={`M${CX + 125} ${CY + 80} A150 150 0 0 1 ${CX} ${CY + 152}`} fill="none" stroke="#ffffff14" strokeWidth="12" strokeLinecap="round" />
        </g>
        <circle cx={CX} cy={CY} r="6" fill="#dfe4e0" />

        {/* Nålarm, nålen ligger i spåret */}
        <circle cx="735" cy="78" r="34" fill="#1b1e1c" stroke="#3f4641" strokeWidth="3" />
        <circle cx="735" cy="78" r="14" fill="#727c75" />
        <g className="tt-arm">
          <path d="M735 78 L715 225 L632 290" fill="none" stroke="url(#ttArm)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="604" y="278" width="40" height="24" rx="5" transform="rotate(-42 624 290)" fill="#dfe4e0" />
          <circle cx="616" cy="298" r="3" style={{ fill: 'var(--green)' }} />
        </g>

        {/* Reglage */}
        <circle cx="735" cy="400" r="16" fill="#1b1e1c" style={{ stroke: 'var(--green)' }} strokeWidth="3" />
        <circle className="tt-led" cx="60" cy="410" r="6" style={{ fill: 'var(--green)' }} />
      </svg>
    </div>
  );
}
