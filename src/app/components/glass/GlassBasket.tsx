import React, { useId, useState } from 'react';
import { GlassArt, type GlassArtKey } from './GlassArt';

type Piece = { art: GlassArtKey; x: number; y: number; s: number; k: number };

const PIECES: Piece[] = [
  { art: 'coriander', x: 72, y: 70, s: 112, k: 0 },
  { art: 'milk', x: 150, y: 36, s: 104, k: 1 },
  { art: 'carrot', x: 212, y: 44, s: 122, k: 2 },
  { art: 'capsicum', x: 114, y: 96, s: 100, k: 3 },
  { art: 'banana', x: 196, y: 98, s: 106, k: 4 },
  { art: 'tomato', x: 74, y: 118, s: 86, k: 5 },
  { art: 'apple', x: 236, y: 118, s: 86, k: 6 },
];
const SPILL: Piece[] = [
  { art: 'onion', x: 14, y: 238, s: 74, k: 7 },
  { art: 'lemon', x: 310, y: 262, s: 64, k: 8 },
];

function PieceView({ p }: { p: Piece }) {
  return (
    <div
      className="absolute"
      style={{
        left: p.x, top: p.y, width: p.s, height: p.s,
        animation: `gb-drop 1100ms ${350 + p.k * 150}ms cubic-bezier(.3,.7,.4,1) both`,
      }}
    >
      <div
        className="w-full h-full"
        style={{
          transformOrigin: '50% 90%',
          animation: `gb-turn ${(4.2 + (p.k % 3) * 0.6).toFixed(1)}s ${(-p.k * 0.9).toFixed(1)}s ease-in-out infinite`,
        }}
      >
        <GlassArt art={p.art} size="100%" />
      </div>
    </div>
  );
}

/**
 * The Orchard Glass hero: produce drops into a wicker basket, then idles.
 * Drawn at 390×330 and scaled with `scale` to fit other spaces.
 */
export function GlassBasket({ scale = 1, tilt = 5, className }: { scale?: number; tilt?: number; className?: string }) {
  const [lean, setLean] = useState(0);
  // Unique ids so two baskets on one page (e.g. phone + desktop layouts) don't clash.
  const uid = useId().replace(/:/g, '');
  const id = (name: string) => `gb-${name}-${uid}`;
  return (
    <div
      role="img"
      aria-label="A wicker basket filled with coriander, milk, a carrot, a yellow capsicum, bananas, a tomato and an apple"
      className={className}
      style={{ width: 390 * scale, height: 330 * scale, position: 'relative' }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setLean(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)));
      }}
      onPointerLeave={() => setLean(0)}
    >
      <div style={{ width: 390, height: 330, position: 'absolute', left: 0, top: 0, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <svg viewBox="0 0 390 330" width="390" height="330" aria-hidden="true" className="absolute inset-0 overflow-visible">
          <defs>
            <radialGradient id={id('shadow')} cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#5A2E10" stopOpacity="0.26" /><stop offset="1" stopColor="#5A2E10" stopOpacity="0" /></radialGradient>
          </defs>
          <ellipse cx="195" cy="320" rx="170" ry="16" fill={`url(#${id('shadow')})`} />
        </svg>
        <div className="absolute inset-0" style={{ transform: `rotate(${(lean * tilt).toFixed(2)}deg)`, transformOrigin: '50% 96%', transition: 'transform 500ms cubic-bezier(.2,.8,.2,1)' }}>
          <div className="absolute inset-0" style={{ animation: 'gb-settle 800ms cubic-bezier(.2,.8,.2,1) both' }}>
            <svg viewBox="0 0 390 330" width="390" height="330" aria-hidden="true" className="absolute inset-0 overflow-visible">
              <path d="M88 188C88 34 302 34 302 188" stroke="#C47F35" strokeWidth="15" fill="none" strokeLinecap="round" />
              <path d="M88 188C88 34 302 34 302 188" stroke="#EDBB78" strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray="10 9" opacity="0.8" />
            </svg>
          </div>
          {PIECES.map((p) => <PieceView key={p.art} p={p} />)}
          <div className="absolute inset-0" style={{ transformOrigin: '50% 96%', animation: 'gb-settle 800ms cubic-bezier(.2,.8,.2,1) both, gb-squash 600ms 1150ms ease-out 1' }}>
            <svg viewBox="0 0 390 330" width="390" height="330" aria-hidden="true" className="absolute inset-0 overflow-visible">
              <defs>
                <linearGradient id={id('wick')} x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stopColor="#EDB66F" /><stop offset="1" stopColor="#C47F35" /></linearGradient>
                <linearGradient id={id('rim')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F1C27F" /><stop offset="1" stopColor="#C88236" /></linearGradient>
                <linearGradient id={id('mg')} x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0.35" stopColor="#000000" /><stop offset="1" stopColor="#FFFFFF" /></linearGradient>
                <mask id={id('m')} maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill={`url(#${id('mg')})`} /></mask>
                <pattern id={id('dot')} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2" cy="2" r="1.15" fill="#4A2208" /></pattern>
                <radialGradient id={id('hi')} cx="0.3" cy="0.1" r="0.6"><stop offset="0" stopColor="#FFFFFF" stopOpacity="0.45" /><stop offset="1" stopColor="#FFFFFF" stopOpacity="0" /></radialGradient>
                <clipPath id={id('clip')}><path d="M60 188H330L305 304Q302 318 288 318H102Q88 318 85 304Z" /></clipPath>
              </defs>
              <path d="M60 188H330L305 304Q302 318 288 318H102Q88 318 85 304Z" fill={`url(#${id('wick')})`} />
              <g clipPath={`url(#${id('clip')})`} strokeLinecap="round">
                <path d="M50 216Q195 226 340 216M50 244Q195 254 340 244M50 272Q195 282 340 272M50 300Q195 310 340 300" stroke="#B06C28" strokeWidth="3.5" fill="none" />
                <path d="M50 230Q195 240 340 230M50 258Q195 268 340 258M50 286Q195 296 340 286" stroke="#F3C989" strokeWidth="2.5" fill="none" opacity="0.7" />
                <path d="M96 188L104 320M134 188L138 320M172 188L174 320M210 188L210 320M248 188L246 320M286 188L282 320" stroke="#B06C28" strokeWidth="3" opacity="0.55" />
                <rect x="60" y="188" width="270" height="130" fill={`url(#${id('dot')})`} mask={`url(#${id('m')})`} opacity="0.45" />
                <rect x="60" y="188" width="270" height="130" fill={`url(#${id('hi')})`} />
              </g>
              <rect x="48" y="174" width="294" height="26" rx="13" fill={`url(#${id('rim')})`} />
              <path d="M64 180L74 194M84 180L94 194M104 180L114 194M124 180L134 194M144 180L154 194M164 180L174 194M184 180L194 194M204 180L214 194M224 180L234 194M244 180L254 194M264 180L274 194M284 180L294 194M304 180L314 194M324 180L332 192" stroke="#B87430" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
              <path d="M62 179H328" stroke="#FFE3B0" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
              <g transform="rotate(-6 195 254)">
                <ellipse cx="195" cy="254" rx="50" ry="25" fill="#2F7A4A" />
                <ellipse cx="195" cy="254" rx="44" ry="20" fill="none" stroke="#F6EED9" strokeWidth="1.5" opacity="0.7" />
                <text x="195" y="260" textAnchor="middle" fontFamily="Fraunces, Georgia, serif" fontSize="17" fill="#F6EED9">trolleybee</text>
              </g>
            </svg>
          </div>
          {SPILL.map((p) => <PieceView key={p.art} p={p} />)}
        </div>
      </div>
    </div>
  );
}
