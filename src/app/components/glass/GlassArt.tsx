import React from 'react';
import { GLASS_ART, GLASS_ART_DEFS, type GlassArtKey } from './glassArtData';
import type { ItemCategory } from '../../lib/types';
import { cn } from '../ui/utils';

export type { GlassArtKey };

/**
 * Shared SVG gradients, halftone pattern and shapes for every GlassArt.
 * Render it ONCE near the root of the app; each <GlassArt> then only
 * draws its own small group, which keeps the DOM light.
 */
export function GlassArtSprite() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      dangerouslySetInnerHTML={{ __html: `<defs>${GLASS_ART_DEFS}</defs>` }}
    />
  );
}

type GlassArtProps = {
  art: GlassArtKey;
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  /** Give a label only when the picture carries meaning on its own. */
  label?: string;
};

/** One gradient + halftone illustration (item, category or list icon). */
export function GlassArt({ art, size = 40, className, style, label }: GlassArtProps) {
  const markup = GLASS_ART[art] ?? GLASS_ART.box;
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={cn('block shrink-0 overflow-visible', className)}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

/* ── Mappings ─────────────────────────────────────────────────────────── */

export const CATEGORY_ART: Record<ItemCategory, GlassArtKey> = {
  dairy: 'milk',
  grains: 'rice',
  vegetables: 'carrot',
  fruits: 'apple',
  meat: 'drumstick',
  seafood: 'fish',
  beverages: 'juice',
  snacks: 'chips',
  spices: 'spices',
  bakery: 'bread',
  frozen: 'frozen',
  household: 'detergent',
  personal_care: 'lotion',
  baby: 'baby',
  other: 'box',
};

/** Soft glow colour that sits behind each illustration in a glass tile. */
export const ART_GLOW: Partial<Record<GlassArtKey, string>> = {
  rice: '#F4E3B8', dal: '#F8D27A', milk: '#C9D9FB', eggs: '#F7DDBE', paneer: '#EFE6CC', curd: '#F2B9A0',
  onion: '#F2C2D4', tomato: '#F7C3B4', potato: '#EAD6B4', carrot: '#F8C79A', chilli: '#F5B4AC',
  capsicum: '#F8E08A', coriander: '#CFE2B0', banana: '#F8E39A', apple: '#F5B8B0', mango: '#F8D27A',
  lemon: '#F6EBA0', bread: '#F4D6A8', atta: '#EFE2C8', oil: '#F6E08A', tea: '#E8C9A8', biscuits: '#F4D6A8',
  detergent: '#BFE0F7', soap: '#F7C8DA', drumstick: '#F2C2A8', fish: '#C9DDF2', juice: '#F8C79A',
  chips: '#F8D27A', spices: '#F5B4AC', frozen: '#CFE6F5', lotion: '#E6DCF5', baby: '#F7D3DE', box: '#E6DCCB',
  home: '#F7BE8A', office: '#BFD3FF', party: '#F7B4CB', trolley: '#F8D27A', pan: '#E6DCCB',
  broom: '#F6E08A', cake: '#F7B4CB', notepad: '#F6E7B0', pills: '#BFE0F7', paw: '#E8C9A8',
};

/** The app stores list icons as emoji; this maps them to the drawn versions. */
export const LIST_ICON_ART: Record<string, GlassArtKey> = {
  '🏠': 'home', '🏢': 'office', '🎉': 'party', '🛒': 'trolley', '🍳': 'pan',
  '🧹': 'broom', '🎂': 'cake', '📝': 'notepad', '💊': 'pills', '🐾': 'paw',
};

export function artForListIcon(icon: string | null | undefined): GlassArtKey {
  return (icon && LIST_ICON_ART[icon]) || 'trolley';
}

/* Item names (English plus a few common Indian names) that have their own drawing. */
const NAME_ART: Array<[RegExp, GlassArtKey]> = [
  [/\b(rice|basmati|sona|chawal|poha)\b/i, 'rice'],
  [/\b(dal|daal|toor|moong|masoor|chana|lentil|rajma|urad)\b/i, 'dal'],
  [/\b(milk|doodh)\b/i, 'milk'],
  [/\b(egg|eggs|anda)\b/i, 'eggs'],
  [/\b(paneer|cheese|butter|ghee)\b/i, 'paneer'],
  [/\b(curd|yogurt|yoghurt|dahi|buttermilk)\b/i, 'curd'],
  [/\b(onion|onions|pyaz|pyaaz|shallot)\b/i, 'onion'],
  [/\b(tomato|tomatoes|tamatar)\b/i, 'tomato'],
  [/\b(potato|potatoes|aloo|alu)\b/i, 'potato'],
  [/\b(carrot|carrots|gajar)\b/i, 'carrot'],
  [/\b(chilli|chillies|chili|mirchi|green chilli)\b/i, 'chilli'],
  [/\b(capsicum|bell pepper|pepper)\b/i, 'capsicum'],
  [/\b(coriander|dhania|cilantro|mint|pudina|curry leaves|spinach|palak|methi)\b/i, 'coriander'],
  [/\b(banana|bananas|kela)\b/i, 'banana'],
  [/\b(apple|apples|seb)\b/i, 'apple'],
  [/\b(mango|mangoes|aam)\b/i, 'mango'],
  [/\b(lemon|lemons|lime|nimbu)\b/i, 'lemon'],
  [/\b(bread|pav|bun|loaf)\b/i, 'bread'],
  [/\b(atta|flour|maida|besan|rava|sooji|suji)\b/i, 'atta'],
  [/\b(oil|tel)\b/i, 'oil'],
  [/\b(tea|chai|coffee)\b/i, 'tea'],
  [/\b(biscuit|biscuits|cookies|cookie|rusk)\b/i, 'biscuits'],
  [/\b(detergent|surf|washing powder|dishwash|vim|cleaner|phenyl)\b/i, 'detergent'],
  [/\b(soap|shampoo|handwash|body wash)\b/i, 'soap'],
  [/\b(chicken|mutton|meat)\b/i, 'drumstick'],
  [/\b(fish|prawn|prawns|shrimp)\b/i, 'fish'],
  [/\b(juice|soda|cola)\b/i, 'juice'],
  [/\b(chips|namkeen|crisps)\b/i, 'chips'],
];

/** Pick the best illustration for a grocery item: its own drawing, else its category's. */
export function artForItem(name: string | null | undefined, category?: ItemCategory | null): GlassArtKey {
  const n = name ?? '';
  for (const [re, key] of NAME_ART) if (re.test(n)) return key;
  return (category && CATEGORY_ART[category]) || 'box';
}

/* ── Glass tile: an illustration sitting in a frosted bubble with a glow ── */

type GlassTileProps = {
  art: GlassArtKey;
  size?: number;
  /** Illustration size as a share of the tile (default 0.76). */
  fill?: number;
  glow?: string;
  radius?: number;
  className?: string;
  label?: string;
};

export function GlassTile({ art, size = 48, fill = 0.76, glow, radius, className, label }: GlassTileProps) {
  const g = glow ?? ART_GLOW[art] ?? '#F3E4D4';
  return (
    <span
      className={cn('glass-tile inline-flex items-center justify-center shrink-0', className)}
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size * 0.34),
        background: `radial-gradient(circle at 50% 74%, ${g}, transparent 72%), var(--glass-tile)`,
      }}
    >
      <GlassArt art={art} size={Math.round(size * fill)} label={label} />
    </span>
  );
}
