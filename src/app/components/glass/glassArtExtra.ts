/* More Orchard Glass illustrations: extra everyday items plus one fallback drawing per category.
   They reuse the shared gradients from GLASS_ART_DEFS (ga-sh shade, ga-dot halftone, ga-hi shine). */

/** A shape with the standard glass finish: colour, shade, halftone and highlight. */
const L = (d: string, fill: string, dot = 0.4) =>
  `<path d="${d}" fill="${fill}"/><path d="${d}" fill="url(#ga-sh)"/>` +
  `<path d="${d}" fill="url(#ga-dot)" mask="url(#ga-m)" opacity="${dot}"/><path d="${d}" fill="url(#ga-hi)"/>`;

const circ = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
const C = (cx: number, cy: number, r: number, fill: string, dot = 0.4) => L(circ(cx, cy, r), fill, dot);
const E = (cx: number, cy: number, rx: number, ry: number, fill: string, dot = 0.4) => L(ell(cx, cy, rx, ry), fill, dot);
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
const R = (x: number, y: number, w: number, h: number, r: number, fill: string, dot = 0.4) => L(rr(x, y, w, h, r), fill, dot);
const leaf = (d: string) => `<path d="${d}" fill="url(#ga-leaf)"/>`;
const line = (d: string, stroke: string, w = 3) =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;

export const GLASS_ART_EXTRA = {
  /* ── Veg & fruit ── */
  cucumber:
    `<g transform="rotate(-28 60 60)">${R(14, 44, 92, 32, 16, '#4FA24A')}` +
    line('M30 52V68M46 50V70M62 50V70M78 50V70M92 54V66', '#8CCB6A', 2.5) + `</g>`,
  cauliflower:
    leaf('M24 70Q16 54 34 52Q40 66 60 72Q80 66 86 52Q104 54 96 70Q90 100 60 104Q30 100 24 70Z') +
    C(42, 50, 17, '#F3EBD2') + C(66, 42, 20, '#F6EFD9') + C(82, 56, 15, '#EFE5C8') + C(56, 62, 16, '#F6EFD9'),
  cabbage:
    C(60, 62, 40, '#8FCB5A', 0.35) +
    line('M60 24Q40 50 60 100M60 24Q80 50 60 100M28 52Q60 66 92 52M30 74Q60 86 90 74', '#5E9E3C', 2.5),
  brinjal:
    L('M72 34Q100 42 92 68Q84 98 52 102Q28 102 26 84Q30 66 52 54Q64 44 72 34Z', '#6A3C8E') +
    L('M62 30Q74 18 88 30Q92 40 80 42Q70 44 62 30Z', '#3F9B4E') + line('M76 30Q78 18 84 12', '#3F8F45', 3),
  beans:
    line('M22 86Q40 40 98 26', '#3F9B4E', 12) + line('M24 100Q54 60 104 52', '#5CB45A', 12) +
    line('M22 86Q40 40 98 26', 'rgba(255,255,255,0.25)', 3),
  garlic:
    L('M60 18Q64 34 82 46Q98 60 90 80Q80 100 60 100Q40 100 30 80Q22 60 38 46Q56 34 60 18Z', '#F4EEF0') +
    line('M60 34Q48 60 52 96M60 34Q72 60 68 96', '#D9C3D4', 2.5),
  ginger:
    E(46, 70, 22, 16, '#D9AE72') + E(74, 58, 20, 14, '#E2B97F') + E(86, 82, 16, 12, '#D4A468') + E(36, 46, 12, 9, '#E2B97F') +
    line('M32 74Q46 66 58 72M64 60Q76 54 86 60', '#B98749', 2),
  orange:
    C(60, 64, 38, '#F59A2B', 0.45) + leaf('M60 28Q70 12 90 16Q82 34 60 28Z') +
    `<circle cx="60" cy="30" r="3" fill="#6B8F2E"/>`,
  grapes:
    line('M62 16Q60 28 64 36', '#7A5A2E', 4) + leaf('M64 24Q78 8 96 16Q88 34 64 24Z') +
    C(44, 48, 12, '#7B4BB8') + C(68, 46, 12, '#8858C4') + C(56, 62, 12, '#7B4BB8') + C(32, 66, 12, '#8858C4') +
    C(78, 66, 12, '#7B4BB8') + C(44, 80, 12, '#8858C4') + C(68, 82, 12, '#7B4BB8') + C(56, 96, 11, '#8858C4'),
  watermelon:
    L('M10 42A50 50 0 0 0 110 42Z', '#3F9B4E', 0.3) + L('M17 42A43 43 0 0 0 103 42Z', '#F4F7E0', 0.2) +
    L('M22 42A38 38 0 0 0 98 42Z', '#EE5A5F', 0.4) +
    `<g fill="#2A2A30"><ellipse cx="44" cy="58" rx="2.4" ry="4"/><ellipse cx="60" cy="68" rx="2.4" ry="4"/><ellipse cx="76" cy="58" rx="2.4" ry="4"/><ellipse cx="60" cy="52" rx="2.4" ry="4"/></g>`,
  coconut:
    C(60, 64, 38, '#8A5A36', 0.5) + `<g fill="#3B2314"><circle cx="48" cy="56" r="4.5"/><circle cx="68" cy="56" r="4.5"/><circle cx="58" cy="72" r="4.5"/></g>`,

  /* ── Staples, dairy & bakery ── */
  sugar:
    L('M30 34Q60 24 90 34L94 98Q60 106 26 98Z', '#F4F7FC', 0.3) + `<path d="M28 58Q60 66 92 58V76Q60 84 28 76Z" fill="#7FB2F0"/>` +
    `<g fill="#FFFFFF" stroke="#C8D6EE" stroke-width="1.5"><rect x="42" y="14" width="14" height="14" rx="3"/><rect x="58" y="10" width="14" height="14" rx="3"/><rect x="64" y="22" width="12" height="12" rx="3"/></g>`,
  salt:
    R(38, 40, 44, 62, 12, '#EAF0F8', 0.3) + R(36, 22, 48, 24, 10, '#8FA0B8', 0.3) +
    `<g fill="#EAF0F8"><circle cx="50" cy="32" r="2.4"/><circle cx="60" cy="32" r="2.4"/><circle cx="70" cy="32" r="2.4"/></g>` +
    line('M50 64H70M50 76H70', '#B9C8DE', 2.5),
  noodles:
    line('M30 56Q40 26 52 52Q62 20 72 52Q82 30 92 56', '#F6D168', 5) + line('M26 60Q44 40 60 60Q76 38 94 60', '#F2C046', 5) +
    L('M16 60H104Q102 96 60 102Q18 96 16 60Z', '#F26B4E') + line('M82 14L66 50M94 18L74 52', '#C98A3B', 3.5),
  pasta:
    `<g transform="rotate(-24 60 60)">${R(18, 36, 64, 22, 8, '#F2D27A')}${line('M32 38V56M44 38V56M56 38V56M68 38V56', '#D9B04C', 2)}</g>` +
    `<g transform="rotate(-24 60 78)">${R(34, 66, 64, 22, 8, '#F6DC8E')}${line('M48 68V86M60 68V86M72 68V86M84 68V86', '#D9B04C', 2)}</g>`,
  jam:
    R(32, 44, 56, 56, 12, '#D63C57') + R(30, 30, 60, 18, 6, '#E8E0D0', 0.3) +
    `<path d="M26 40Q60 52 94 40L90 50Q60 60 30 50Z" fill="#F4B0BE" opacity="0.9"/>` +
    `<rect x="42" y="66" width="36" height="22" rx="6" fill="#FFF3E0"/>` + C(60, 77, 6, '#D63C57', 0.1),
  honey:
    R(30, 40, 60, 62, 14, '#F2A71E') + R(34, 26, 52, 18, 6, '#6B3A22', 0.3) +
    `<path d="M60 56L72 63V77L60 84L48 77V63Z" fill="#FFF3CC"/>` + line('M44 98Q60 106 76 98', '#D98B0E', 2.5),
  icecream:
    L('M38 56L60 108L82 56Z', '#E3A857', 0.45) + line('M46 66L72 66M50 80L70 80', '#C98A3B', 2) +
    C(60, 46, 26, '#F6B8CF') + C(44, 40, 14, '#8A5A36') + C(76, 42, 12, '#F8E3A0') +
    `<path d="M34 54Q44 70 52 56Z" fill="#F6B8CF"/>`,

  /* ── Drinks & snacks ── */
  water:
    L('M50 38H70Q82 46 82 60V98Q82 106 74 106H46Q38 106 38 98V60Q38 46 50 38Z', '#BFE3F8', 0.3) +
    R(52, 22, 16, 18, 4, '#3F7FE0', 0.3) + `<rect x="38" y="64" width="44" height="22" fill="#4FA6E8" opacity="0.85"/>` +
    line('M48 74H72', '#FFFFFF', 3),
  colddrink:
    R(36, 22, 48, 82, 10, '#E23B3B', 0.45) + `<rect x="36" y="22" width="48" height="10" rx="4" fill="#C9CDD6"/>` +
    `<rect x="36" y="94" width="48" height="10" rx="4" fill="#C9CDD6"/>` + line('M40 62Q60 44 80 62', '#FFFFFF', 5),
  chocolate:
    `<g transform="rotate(-18 60 60)">${R(26, 30, 68, 60, 8, '#6B3A22', 0.5)}` +
    line('M48 30V90M70 30V90M26 50H94M26 70H94', '#8A5A3A', 2.5) + `<rect x="26" y="74" width="68" height="16" rx="4" fill="#E9B9A0"/></g>`,
  popcorn:
    C(44, 34, 12, '#FFF3CC') + C(62, 28, 13, '#FFF8E0') + C(80, 36, 12, '#FFF3CC') + C(54, 44, 12, '#FFF8E0') + C(72, 46, 11, '#FFF3CC') +
    L('M30 50H90L82 104H38Z', '#F2F2F4', 0.3) + `<path d="M42 50L46 104H52L50 50ZM58 50V104H64V50ZM72 50L68 104H74L78 50Z" fill="#E8483A"/>`,
  nuts:
    `<g transform="rotate(-24 40 50)">${E(40, 50, 18, 28, '#C98F55')}</g>` +
    `<g transform="rotate(30 80 54)">${E(80, 54, 17, 27, '#D9A066')}</g>` +
    `<g transform="rotate(-80 58 90)">${E(58, 90, 16, 25, '#B97D45')}</g>`,
  sauce:
    L('M52 30H68V40Q84 48 84 68V98Q84 106 76 106H44Q36 106 36 98V68Q36 48 52 40Z', '#D63C2E') +
    R(50, 14, 20, 18, 4, '#F4F4F6', 0.3) + `<rect x="40" y="64" width="40" height="26" rx="8" fill="#FFF3E0"/>` + C(60, 77, 7, '#D63C2E', 0.1),

  /* ── Household & personal care ── */
  toothpaste:
    `<g transform="rotate(-32 60 60)">${R(26, 46, 62, 28, 8, '#FFFFFF', 0.3)}<rect x="40" y="46" width="30" height="28" fill="#4FA6E8" opacity="0.9"/>` +
    `<rect x="86" y="50" width="20" height="20" rx="5" fill="#3F7FE0"/>` + line('M22 50V70M18 52V68', '#C9CDD6', 3) + `</g>`,
  tissue:
    R(22, 54, 76, 46, 10, '#7FC4E8') + `<rect x="36" y="68" width="48" height="8" rx="4" fill="#4A8FC0"/>` +
    L('M40 58Q44 20 56 24Q62 34 66 18Q78 20 80 58Z', '#FFFFFF', 0.25),
  garbagebag:
    L('M40 28Q50 20 60 28Q70 20 80 28L78 40Q100 54 96 82Q90 104 60 104Q30 104 24 82Q20 54 42 40Z', '#3B3B44', 0.25) +
    `<path d="M44 40Q60 52 76 40" stroke="#F2C94C" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  razor:
    `<g transform="rotate(-30 60 60)">${R(22, 64, 70, 16, 8, '#4FA6E8')}${R(76, 42, 32, 24, 6, '#C9CDD6', 0.3)}` +
    `<rect x="82" y="48" width="20" height="3" fill="#8F96A4"/><rect x="82" y="56" width="20" height="3" fill="#8F96A4"/></g>`,
  batteries:
    R(40, 30, 40, 74, 8, '#2F7A4A', 0.45) + `<rect x="40" y="30" width="40" height="22" rx="8" fill="#DCF24A"/>` +
    R(52, 18, 16, 14, 4, '#C9CDD6', 0.3) + line('M60 68V84M52 76H68', '#DCF24A', 4),
  cottonbuds:
    line('M30 100L82 30', '#E8D3A8', 5) + line('M52 100L96 40', '#E8D3A8', 5) +
    C(82, 28, 9, '#FFFFFF', 0.2) + C(96, 38, 9, '#FFFFFF', 0.2) + C(30, 100, 7, '#FFFFFF', 0.2) + C(52, 100, 7, '#FFFFFF', 0.2),

  /* ── One fallback drawing per category ── */
  cat_dairy:
    R(30, 40, 30, 62, 8, '#F4F7FC', 0.3) + R(34, 24, 22, 20, 5, '#5C86E8', 0.3) + `<rect x="30" y="64" width="30" height="16" fill="#B9CAEF"/>` +
    L('M58 98L102 84L102 62Q80 66 58 58Z', '#F6D56A') + `<g fill="#E2B63E"><circle cx="76" cy="76" r="4"/><circle cx="90" cy="72" r="3"/><circle cx="70" cy="88" r="2.5"/></g>`,
  cat_grains:
    line('M60 100V40M40 100L46 46M80 100L74 46', '#C98A3B', 3) +
    [[60, 34, 0], [46, 40, -20], [74, 40, 20]].map(([x, y, r]) =>
      `<g transform="rotate(${r} ${x} ${y})">${E(x - 6, y + 14, 5, 9, '#E0A93B')}${E(x + 6, y + 14, 5, 9, '#D9A441')}${E(x - 6, y, 5, 9, '#D9A441')}${E(x + 6, y, 5, 9, '#E0A93B')}${E(x, y - 14, 5, 9, '#E0A93B')}</g>`).join('') +
    `<rect x="36" y="78" width="48" height="10" rx="4" fill="#E8603C"/>`,
  cat_vegetables:
    L('M60 104Q18 96 22 56Q26 30 48 36Q56 18 72 30Q98 28 98 58Q100 96 60 104Z', '#6FBF4E') +
    line('M60 102V50M60 82Q42 72 36 54M60 74Q80 66 86 52', '#3F8F45', 2.5) + leaf('M44 38Q54 28 62 40Q50 46 44 38Z'),
  cat_fruits:
    L('M18 70H102Q98 104 60 106Q22 104 18 70Z', '#E8C892', 0.35) +
    C(44, 56, 20, '#E0403C') + C(76, 56, 19, '#F59A2B') + C(60, 38, 18, '#9CCB3C') + leaf('M62 22Q72 10 86 14Q80 28 62 22Z'),
  cat_meat:
    L('M20 62Q18 30 52 28Q92 24 102 56Q110 88 76 96Q30 104 20 62Z', '#F6F0E6', 0.3) +
    L('M28 62Q28 38 54 36Q84 34 92 56Q98 82 74 88Q38 94 28 62Z', '#D9534F', 0.45) +
    C(70, 62, 10, '#F6F0E6', 0.2) + line('M40 52Q52 44 64 48', '#EE8A86', 3),
  cat_seafood:
    L('M30 36Q82 20 96 62Q100 86 76 98Q86 76 70 62Q52 48 30 56Z', '#F58A5A', 0.45) +
    line('M52 42Q58 56 50 66M68 46Q74 58 68 70M82 56Q86 68 82 80', '#D9663A', 2.5) +
    line('M30 56Q18 54 12 44M30 36Q18 30 14 20', '#F58A5A', 3) + `<circle cx="38" cy="46" r="2.6" fill="#2A2A30"/>`,
  cat_beverages:
    line('M72 14L66 52', '#E0608C', 4.5) +
    L('M30 36H90L82 104H38Z', '#CFE6F5', 0.3) + L('M33 56H87L82 104H38Z', '#F7A531', 0.4) +
    C(88, 36, 14, '#F4D63A') + line('M88 24V48M76 36H100M80 27L96 45M96 27L80 45', '#FFF3B0', 1.5),
  cat_snacks:
    C(60, 62, 40, '#D9A066', 0.5) +
    `<g fill="#5A3321"><ellipse cx="46" cy="50" rx="6" ry="5"/><ellipse cx="72" cy="46" rx="6" ry="5"/><ellipse cx="62" cy="68" rx="6" ry="5"/><ellipse cx="40" cy="74" rx="5" ry="4"/><ellipse cx="82" cy="72" rx="5" ry="4"/></g>`,
  cat_spices:
    L('M20 74H64Q62 98 42 100Q22 98 20 74Z', '#F4F4F6', 0.3) + L('M20 74Q42 50 64 74Z', '#E23B2E') +
    L('M60 90H104Q102 108 82 110Q62 108 60 90Z', '#F4F4F6', 0.3) + L('M60 90Q82 68 104 90Z', '#F2B32E') +
    L('M44 52H84Q82 72 64 74Q46 72 44 52Z', '#F4F4F6', 0.3) + L('M44 52Q64 30 84 52Z', '#6FBF4E'),
  cat_bakery:
    L('M14 74Q26 34 60 30Q94 34 106 74Q86 62 74 66Q60 52 46 66Q34 62 14 74Z', '#E1A257') +
    line('M46 66Q50 46 60 32M74 66Q70 46 60 32M30 70Q36 50 46 40M90 70Q84 50 74 40', '#C0803A', 2.5),
  cat_frozen:
    C(60, 62, 42, '#8FC9F0', 0.35) +
    line('M60 26V98M29 44L91 80M29 80L91 44', '#FFFFFF', 4.5) +
    line('M52 32L60 40L68 32M52 92L60 84L68 92', '#FFFFFF', 3),
  cat_household:
    R(34, 50, 44, 54, 12, '#3FB59E') + R(48, 30, 18, 24, 5, '#2F8F7D', 0.3) + R(40, 22, 40, 14, 6, '#F4F4F6', 0.3) +
    line('M80 28H98V38', '#F4F4F6', 4) + `<rect x="42" y="66" width="28" height="22" rx="6" fill="#E9FBF6"/>`,
  cat_personal_care:
    `<g transform="rotate(-38 60 60)">${R(10, 52, 66, 16, 8, '#7CC4B0')}${R(74, 44, 34, 32, 6, '#F4F4F6', 0.3)}` +
    `<g stroke="#4FA6E8" stroke-width="3" stroke-linecap="round"><path d="M80 44V34M88 44V32M96 44V34M104 44V36"/></g></g>`,
  cat_baby:
    R(36, 54, 40, 50, 12, '#F4F7FC', 0.3) + `<rect x="36" y="72" width="40" height="8" fill="#F2A3BF"/>` +
    R(32, 44, 48, 14, 6, '#F2A3BF', 0.3) + L('M44 44Q44 14 56 12Q68 14 68 44Z', '#F4C98A'),
  cat_other:
    L('M26 44H94L102 104H18Z', '#F1E3C4', 0.35) + line('M44 44V36Q44 18 60 18Q76 18 76 36V44', '#C98A3B', 4) +
    leaf('M48 82Q56 62 76 66Q74 86 48 82Z') + line('M52 80L70 70', '#3F8F45', 2),
} as const;

export type ExtraArtKey = keyof typeof GLASS_ART_EXTRA;
