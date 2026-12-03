import React from 'react';
import { GlassArt, type GlassArtKey } from './GlassArt';
import { GlassBasket } from './GlassBasket';

export type OnboardSceneKey = 'welcome' | 'quickadd' | 'voice' | 'swipe' | 'budget' | 'buyagain' | 'family';

const LABELS: Record<OnboardSceneKey, string> = {
  welcome: 'A wicker basket of fresh vegetables, fruit and milk',
  quickadd: 'A typed line, 2 kg rice and 1 L milk, turning into list items for rice, milk and tomatoes',
  voice: 'A microphone sending out sound waves, with an onion, a tomato and a carrot appearing around it',
  swipe: 'Three list items: one swiped right to show Edit, one with a quantity badge, one swiped left to show Delete',
  budget: 'A jar filling with coins next to a budget card showing 2,140 of 3,000 rupees spent',
  buyagain: 'A Buy again card suggesting milk, eggs and bread',
  family: 'A house holding a shared list, with four family members connected to it',
};

const pop = (ms: number) => `os-pop 700ms ${ms}ms cubic-bezier(.3,1.5,.5,1) both`;
const slide = (ms: number) => `os-slide 600ms ${ms}ms cubic-bezier(.2,.8,.2,1) both`;
const bob = (dur: number, phase: number) => `os-bob ${dur}s ${phase}s ease-in-out infinite`;
const drop = (ms: number) => `gb-drop 1100ms ${ms}ms cubic-bezier(.3,.7,.4,1) both`;

function Floater({ art, x, y, s, enter, dur = 4.2, phase = 0 }: { art: GlassArtKey; x: number; y: number; s: number; enter: string; dur?: number; phase?: number }) {
  return (
    <div className="absolute" style={{ left: x, top: y, width: s, height: s, animation: enter }}>
      <div className="w-full h-full" style={{ animation: bob(dur, phase) }}>
        <GlassArt art={art} size="100%" />
      </div>
    </div>
  );
}

const card = 'absolute rounded-[28px] border border-white/90 dark:border-white/15 backdrop-blur-xl shadow-[0_20px_44px_rgba(120,70,80,0.14)]';
const cardBg = { background: 'var(--glass-strong)' };

function SceneDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        <pattern id="os-dot" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="1.8" cy="1.8" r="1.05" fill="#2A1404" /></pattern>
        <linearGradient id="os-mg" x1="0.1" y1="0.05" x2="0.95" y2="1"><stop offset="0.42" stopColor="#000000" /><stop offset="1" stopColor="#FFFFFF" /></linearGradient>
        <mask id="os-m" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#os-mg)" /></mask>
        <radialGradient id="os-hi" cx="0.3" cy="0.18" r="0.7"><stop offset="0" stopColor="#FFFFFF" stopOpacity="0.75" /><stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0" /></radialGradient>
        <linearGradient id="os-mic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#A9BDF7" /><stop offset="1" stopColor="#3F5FD0" /></linearGradient>
        <linearGradient id="os-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FBE29A" /><stop offset="1" stopColor="#E29A1E" /></linearGradient>
        <linearGradient id="os-roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F6A07E" /><stop offset="1" stopColor="#C9532F" /></linearGradient>
        <linearGradient id="os-wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF6EC" /><stop offset="1" stopColor="#F1D9C2" /></linearGradient>
      </defs>
    </svg>
  );
}

function QuickAdd() {
  const rows: Array<{ name: string; qty: string; art: GlassArtKey; glow: string }> = [
    { name: 'Rice', qty: '2 kg', art: 'rice', glow: '#F4E3B8' },
    { name: 'Milk', qty: '1 L', art: 'milk', glow: '#C9D9FB' },
    { name: 'Tomatoes', qty: '1 kg', art: 'tomato', glow: '#F7C3B4' },
  ];
  return (
    <>
      <div className="absolute left-[40px] top-[14px] w-[310px] h-[52px] pl-[18px] pr-2 rounded-full border border-white/95 dark:border-white/15 flex items-center gap-2 text-base shadow-[0_12px_28px_rgba(120,70,80,0.12)]" style={{ ...cardBg, animation: slide(150) }}>
        <span className="flex-1">2 kg rice and 1 L milk<span className="inline-block w-[2px] h-[18px] ml-0.5 align-[-3px] bg-foreground" style={{ animation: 'os-caret 1s steps(1) infinite' }} /></span>
        <span className="w-[38px] h-[38px] rounded-full bg-[#1C1C1E] text-[#DCF24A] flex items-center justify-center text-xl leading-none">+</span>
      </div>
      <div className={`${card} left-[72px] top-[92px] w-[246px] p-3.5 flex flex-col gap-2`} style={cardBg}>
        <span className="px-1 text-xs font-semibold tracking-wide uppercase text-muted-foreground">Added 3 items</span>
        {rows.map((r, k) => (
          <div key={r.name} className="h-[50px] pl-1 pr-2.5 rounded-[18px] flex items-center gap-2.5" style={{ background: 'var(--glass-tile)', animation: slide(500 + k * 220) }}>
            <span className="w-[42px] h-[42px] rounded-[14px] flex items-center justify-center" style={{ background: `radial-gradient(circle at 50% 75%, ${r.glow}, transparent 72%)` }}>
              <span style={{ animation: bob(4, -k * 1.2) }}><GlassArt art={r.art} size={34} /></span>
            </span>
            <span className="flex-1 text-[15px] font-medium">{r.name}</span>
            <span className="h-[26px] px-2.5 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center text-xs font-semibold">{r.qty}</span>
          </div>
        ))}
      </div>
      <Floater art="dal" x={4} y={150} s={66} enter={drop(1200)} dur={4.6} phase={-1} />
      <Floater art="lemon" x={326} y={238} s={58} enter={drop(1400)} phase={-2} />
    </>
  );
}

function Voice() {
  const items: Array<[GlassArtKey, number, number, number]> = [['onion', 22, 92, 82], ['tomato', 286, 78, 78], ['carrot', 270, 210, 92], ['coriander', 30, 214, 76]];
  return (
    <>
      {[0, 0.9, 1.8].map((d) => (
        <span key={d} className="absolute left-[95px] top-[82px] w-[200px] h-[200px] rounded-full border-2 border-[rgba(91,127,224,0.45)] bg-[rgba(191,211,255,0.18)]" style={{ animation: `os-ring 2.7s ${d}s ease-out infinite` }} />
      ))}
      <svg viewBox="0 0 120 180" width="120" height="180" className="absolute left-[135px] top-[92px] overflow-visible" style={{ animation: pop(100) }}>
        <path d="M14 80v6a46 46 0 0 0 92 0v-6" stroke="#2E3A6E" strokeWidth="8" fill="none" strokeLinecap="round" />
        <rect x="56" y="132" width="8" height="26" rx="3" fill="#2E3A6E" />
        <rect x="32" y="154" width="56" height="12" rx="6" fill="#2E3A6E" />
        <rect x="30" y="8" width="60" height="110" rx="30" fill="url(#os-mic)" />
        <rect x="30" y="8" width="60" height="110" rx="30" fill="url(#os-dot)" mask="url(#os-m)" opacity="0.45" />
        <path d="M36 44H84M36 58H84M36 72H84" stroke="#2E3A6E" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
        <rect x="30" y="8" width="60" height="110" rx="30" fill="url(#os-hi)" />
      </svg>
      <div className="absolute left-1/2 top-[10px] -translate-x-1/2 whitespace-nowrap h-11 px-4 rounded-[999px_999px_999px_8px] border border-white/95 dark:border-white/15 flex items-center font-display italic text-[17px]" style={{ ...cardBg, animation: pop(400) }}>
        “onions, tomatoes and carrots”
      </div>
      {items.map(([art, x, y, s], k) => <Floater key={art} art={art} x={x} y={y} s={s} enter={pop(700 + k * 220)} dur={4 + (k % 2) * 0.7} phase={-k * 0.8} />)}
    </>
  );
}

function Swipe() {
  const rows = [
    { y: 44, name: 'Paneer', meta: '500 g · Dairy', qty: '1', art: 'paneer' as GlassArtKey, glow: '#EFE6CC', under: '#DCF24A', ink: '#1C1C1E', left: true, action: 'Edit', icon: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z', anim: 'os-swr 1400ms 500ms cubic-bezier(.4,0,.2,1) both', badge: false },
    { y: 132, name: 'Eggs', meta: 'Tap the badge to change', qty: '× 12', art: 'eggs' as GlassArtKey, glow: '#F7DDBE', under: 'transparent', ink: '#1C1C1E', left: true, action: '', icon: '', anim: 'none', badge: true },
    { y: 220, name: 'Biscuits', meta: '2 packs · Snacks', qty: '2', art: 'biscuits' as GlassArtKey, glow: '#F4D6A8', under: '#F6C9D1', ink: '#9E0F28', left: false, action: 'Delete', icon: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6', anim: 'os-swl 1400ms 900ms cubic-bezier(.4,0,.2,1) both', badge: false },
  ];
  return (
    <>
      {rows.map((r) => (
        <div key={r.name} className="absolute left-[40px] w-[310px] h-[66px] rounded-[22px] overflow-hidden" style={{ top: r.y, background: r.under }}>
          {r.action && (
            <span className="absolute inset-y-0 w-[100px] flex items-center justify-center gap-1.5 text-sm font-semibold" style={{ [r.left ? 'left' : 'right']: 0, color: r.ink }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={r.icon} /></svg>{r.action}
            </span>
          )}
          <div className="absolute inset-0 pl-2 pr-4 rounded-[22px] border border-white/95 dark:border-white/10 flex items-center gap-3 shadow-[0_8px_20px_rgba(120,70,80,0.1)]" style={{ background: 'var(--glass-solid)', animation: r.anim }}>
            <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: `radial-gradient(circle at 50% 75%, ${r.glow}, transparent 72%), var(--glass-tile)` }}><GlassArt art={r.art} size={38} /></span>
            <span className="flex-1 flex flex-col"><span className="text-[15px] font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.meta}</span></span>
            <span className={`h-[30px] min-w-[44px] px-2.5 rounded-full flex items-center justify-center text-[13px] font-semibold ${r.badge ? 'bg-[#DCF24A] text-[#1C1C1E]' : 'bg-foreground/10'}`} style={r.badge ? { animation: pop(1300) } : undefined}>{r.qty}</span>
          </div>
        </div>
      ))}
    </>
  );
}

function Budget() {
  return (
    <>
      <svg viewBox="0 0 170 250" width="170" height="250" className="absolute left-[34px] top-[54px] overflow-visible" style={{ animation: 'gb-settle 800ms cubic-bezier(.2,.8,.2,1) both' }}>
        <defs><clipPath id="os-jarclip"><path d="M30 46H140Q156 46 156 62V212Q156 238 130 238H40Q14 238 14 212V62Q14 46 30 46Z" /></clipPath></defs>
        <ellipse cx="85" cy="244" rx="74" ry="8" fill="#5A2E10" opacity="0.12" />
        <g clipPath="url(#os-jarclip)">
          <g style={{ transformBox: 'fill-box', transformOrigin: '50% 100%', animation: 'os-fill 1600ms 500ms cubic-bezier(.2,.8,.2,1) both' }}>
            <rect x="10" y="112" width="150" height="130" fill="url(#os-gold)" />
            <rect x="10" y="112" width="150" height="130" fill="url(#os-dot)" mask="url(#os-m)" opacity="0.4" />
            <path d="M14 112Q40 102 60 112T110 110T156 112V124H14Z" fill="#FCEBB5" opacity="0.8" />
            <ellipse cx="52" cy="160" rx="14" ry="5" fill="#C98316" opacity="0.5" />
            <ellipse cx="108" cy="190" rx="16" ry="5" fill="#C98316" opacity="0.5" />
            <ellipse cx="80" cy="218" rx="15" ry="5" fill="#C98316" opacity="0.5" />
          </g>
        </g>
        <path d="M30 46H140Q156 46 156 62V212Q156 238 130 238H40Q14 238 14 212V62Q14 46 30 46Z" fill="rgba(255,255,255,0.28)" stroke="#FFFFFF" strokeWidth="3" />
        <rect x="26" y="66" width="12" height="140" rx="6" fill="#FFFFFF" opacity="0.6" />
        <rect x="34" y="16" width="102" height="30" rx="10" fill="url(#os-gold)" />
        <rect x="34" y="16" width="102" height="30" rx="10" fill="url(#os-dot)" mask="url(#os-m)" opacity="0.45" />
        <path d="M44 24H126" stroke="#FFF4CF" strokeWidth="3" strokeLinecap="round" />
        <rect x="64" y="22" width="42" height="6" rx="3" fill="#8A5A10" opacity="0.55" />
      </svg>
      {[[92, 40, 900], [120, 30, 1150], [104, 52, 1400]].map(([x, y, d]) => (
        <div key={d} className="absolute w-[34px] h-[34px]" style={{ left: x, top: y, animation: `gb-drop 1000ms ${d}ms cubic-bezier(.3,.7,.4,1) both` }}>
          <svg viewBox="0 0 34 34" width="34" height="34"><circle cx="17" cy="17" r="15" fill="url(#os-gold)" stroke="#C98316" strokeWidth="2" /><text x="17" y="22.5" textAnchor="middle" fontSize="15" fontWeight="700" fill="#8A5A10">₹</text></svg>
        </div>
      ))}
      <div className={`${card} left-[214px] top-[64px] w-[160px] p-3.5 !rounded-3xl flex flex-col gap-1.5`} style={{ ...cardBg, animation: pop(900) }}>
        <span className="text-xs text-muted-foreground">Weekly groceries</span>
        <span className="text-[26px] font-medium tracking-tight">₹2,140</span>
        <span className="text-xs text-muted-foreground">of ₹3,000 budget</span>
        <span className="h-2.5 rounded-full bg-foreground/10 overflow-hidden"><span className="block h-full w-[71%] rounded-full bg-foreground origin-left" style={{ animation: 'os-grow 1200ms 1200ms cubic-bezier(.2,.8,.2,1) both' }} /></span>
        <span className="self-start mt-1 h-[26px] px-2.5 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center text-xs font-semibold">₹860 left</span>
      </div>
      <Floater art="paneer" x={290} y={236} s={74} enter={pop(1500)} dur={4.4} />
    </>
  );
}

function BuyAgain() {
  const items: Array<[string, GlassArtKey, string]> = [['Milk', 'milk', '#C9D9FB'], ['Eggs', 'eggs', '#F7DDBE'], ['Bread', 'bread', '#F4D6A8']];
  const sparks: Array<[number, number, number, string, number]> = [[30, 26, 26, '#DCF24A', 0], [340, 30, 20, 'currentColor', 0.8], [336, 276, 28, '#F7BE8A', 1.4]];
  return (
    <>
      <div className={`${card} left-[28px] top-[54px] w-[334px] p-4 !rounded-[30px] flex flex-col gap-3.5`} style={{ ...cardBg, animation: 'gb-settle 800ms cubic-bezier(.2,.8,.2,1) both' }}>
        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-full bg-[#DCF24A] flex items-center justify-center"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1C1C1E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg></span>
          <span className="flex flex-col"><span className="text-[17px] font-semibold">Buy again</span><span className="text-xs text-muted-foreground">You usually get these every week</span></span>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {items.map(([name, art, glow], k) => (
            <div key={name} className="py-2.5 px-1.5 rounded-[22px] flex flex-col items-center gap-1.5" style={{ background: `radial-gradient(circle at 50% 42%, ${glow}, transparent 66%), var(--glass-tile)`, animation: pop(500 + k * 200) }}>
              <span style={{ animation: bob(4, -k * 1.3) }}><GlassArt art={art} size={62} /></span>
              <span className="text-[13px] font-medium">{name}</span>
              <span className="h-7 px-3 rounded-full bg-[#1C1C1E] text-white flex items-center text-xs font-semibold">+ Add</span>
            </div>
          ))}
        </div>
      </div>
      {sparks.map(([x, y, s, fill, d]) => (
        <svg key={x + y} viewBox="0 0 24 24" width={s} height={s} className="absolute text-foreground" style={{ left: x, top: y, animation: `os-twinkle 2.6s ${d}s ease-in-out infinite` }}><path d="M12 1l2.4 8.6L23 12l-8.6 2.4L12 23l-2.4-8.6L1 12l8.6-2.4z" fill={fill} /></svg>
      ))}
    </>
  );
}

function Family() {
  const people: Array<[string, number, number, string]> = [['P', 22, 64, '#F8D9C4'], ['R', 312, 56, '#CFC6F2'], ['A', 28, 236, '#F6E08A'], ['An', 308, 240, '#F7B4CB']];
  return (
    <>
      <svg viewBox="0 0 390 330" width="390" height="330" className="absolute inset-0 overflow-visible text-foreground">
        <path d="M66 96Q120 120 150 160M326 88Q270 110 240 160M76 262Q120 250 150 236M318 268Q270 252 240 236" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2.5" strokeDasharray="6 8" fill="none" strokeLinecap="round" style={{ animation: 'os-dash 1.2s linear infinite' }} />
      </svg>
      <svg viewBox="0 0 200 200" width="200" height="200" className="absolute left-[95px] top-[88px] overflow-visible" style={{ animation: 'gb-settle 800ms cubic-bezier(.2,.8,.2,1) both' }}>
        <ellipse cx="100" cy="196" rx="86" ry="8" fill="#5A2E10" opacity="0.14" />
        <rect x="132" y="22" width="22" height="44" rx="4" fill="#C9532F" />
        <rect x="28" y="80" width="144" height="112" rx="10" fill="url(#os-wall)" />
        <rect x="28" y="80" width="144" height="112" rx="10" fill="url(#os-dot)" mask="url(#os-m)" opacity="0.22" />
        <path d="M10 92L100 18L190 92Q194 100 184 100H16Q6 100 10 92Z" fill="url(#os-roof)" />
        <path d="M10 92L100 18L190 92Q194 100 184 100H16Q6 100 10 92Z" fill="url(#os-dot)" mask="url(#os-m)" opacity="0.45" />
        <path d="M30 86L100 30L170 86" stroke="#FFC9AE" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.7" />
        <rect x="46" y="112" width="70" height="66" rx="10" fill="#FFFFFF" stroke="#E8CDB4" strokeWidth="2" />
        <circle cx="58" cy="128" r="5" fill="#1C1C1E" /><path d="M56 128l1.6 1.6 3-3" stroke="#DCF24A" strokeWidth="1.8" fill="none" strokeLinecap="round" /><rect x="68" y="125" width="38" height="6" rx="3" fill="#C9C2BC" />
        <circle cx="58" cy="146" r="5" fill="#1C1C1E" /><path d="M56 146l1.6 1.6 3-3" stroke="#DCF24A" strokeWidth="1.8" fill="none" strokeLinecap="round" /><rect x="68" y="143" width="30" height="6" rx="3" fill="#C9C2BC" />
        <circle cx="58" cy="164" r="5" fill="none" stroke="#1C1C1E" strokeWidth="1.5" /><rect x="68" y="161" width="34" height="6" rx="3" fill="#C9C2BC" />
        <rect x="128" y="132" width="32" height="60" rx="8" fill="#B85A36" />
        <circle cx="152" cy="164" r="2.5" fill="#FBE29A" />
        <rect x="28" y="80" width="144" height="112" rx="10" fill="url(#os-hi)" />
      </svg>
      <div className="absolute left-1/2 top-[10px] -translate-x-1/2 whitespace-nowrap h-10 pl-1.5 pr-3.5 rounded-full border border-white/95 dark:border-white/15 flex items-center gap-2 text-sm" style={{ ...cardBg, animation: pop(1400) }}>
        <span className="w-7 h-7 rounded-full bg-[#CFC6F2] text-[#1C1C1E] flex items-center justify-center text-xs font-semibold">R</span>
        <span><b className="font-semibold">Rahul</b> ticked Milk</span>
      </div>
      {people.map(([i, x, y, bg], k) => (
        <div key={i} className="absolute w-[58px] h-[58px]" style={{ left: x, top: y, animation: pop(500 + k * 200) }}>
          <span className="w-[58px] h-[58px] rounded-full border-[3px] border-white flex items-center justify-center font-display text-[22px] text-[#1C1C1E] shadow-[0_10px_22px_rgba(120,70,80,0.16)]" style={{ background: bg, animation: bob(4 + (k % 2) * 0.8, -k * 0.9) }}>{i}</span>
        </div>
      ))}
    </>
  );
}

/** One onboarding illustration, drawn at 390×330 and scaled to fit. Re-key it to replay. */
export function OnboardScene({ scene, scale = 1 }: { scene: OnboardSceneKey; scale?: number }) {
  return (
    <div role="img" aria-label={LABELS[scene]} style={{ width: 390 * scale, height: 330 * scale, position: 'relative' }}>
      <div className="absolute left-0 top-0 w-[390px] h-[330px] text-foreground" style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <SceneDefs />
        {scene === 'welcome' && <GlassBasket />}
        {scene === 'quickadd' && <QuickAdd />}
        {scene === 'voice' && <Voice />}
        {scene === 'swipe' && <Swipe />}
        {scene === 'budget' && <Budget />}
        {scene === 'buyagain' && <BuyAgain />}
        {scene === 'family' && <Family />}
      </div>
    </div>
  );
}
