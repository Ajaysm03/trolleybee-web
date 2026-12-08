import React from 'react';
import { GLASS_ART as BASE_ART, GLASS_ART_DEFS } from './glassArtData';
import { GLASS_ART_EXTRA } from './glassArtExtra';
import type { ItemCategory } from '../../lib/types';
import { cn } from '../ui/utils';

const GLASS_ART: Record<string, string> = { ...BASE_ART, ...GLASS_ART_EXTRA };
export type GlassArtKey = keyof typeof BASE_ART | keyof typeof GLASS_ART_EXTRA;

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
  dairy: 'cat_dairy',
  grains: 'cat_grains',
  vegetables: 'cat_vegetables',
  fruits: 'cat_fruits',
  meat: 'cat_meat',
  seafood: 'cat_seafood',
  beverages: 'cat_beverages',
  snacks: 'cat_snacks',
  spices: 'cat_spices',
  bakery: 'cat_bakery',
  frozen: 'cat_frozen',
  household: 'cat_household',
  personal_care: 'cat_personal_care',
  baby: 'cat_baby',
  other: 'cat_other',
};

/** Soft glow colour that sits behind each illustration in a glass tile. */
export const ART_GLOW: Partial<Record<GlassArtKey, string>> = {
  cucumber: '#CFE8B8', cauliflower: '#EFE6C8', cabbage: '#D5EDB8', brinjal: '#D9C3EE', beans: '#D0EBC0', garlic: '#F0E3EC',
  ginger: '#F1DDB8', orange: '#FBD9A8', grapes: '#DCCBF2', watermelon: '#F9C9CC', coconut: '#E6D2BE',
  sugar: '#DCE8FA', salt: '#DDE6F2', noodles: '#F9D2C4', pasta: '#F8E6B4', jam: '#F6C3CD', honey: '#F9DB9A', icecream: '#F8D6E4',
  water: '#CDE9F8', colddrink: '#F6C4C0', chocolate: '#E3C9B8', popcorn: '#F9E4C4', nuts: '#EBD3B2', sauce: '#F6C7C0',
  toothpaste: '#CFE3F8', tissue: '#CDE7F5', garbagebag: '#D9D9E0', razor: '#D2E3F6', batteries: '#D5EAC8', cottonbuds: '#F1E7D2',
  cat_dairy: '#DCE6FA', cat_grains: '#F5E3B8', cat_vegetables: '#D5EDB8', cat_fruits: '#FBDCC0', cat_meat: '#F6CFCB',
  cat_seafood: '#FAD3C0', cat_beverages: '#FBE3B8', cat_snacks: '#EFD6B8', cat_spices: '#F8D9C2', cat_bakery: '#F3DDBC',
  cat_frozen: '#D2EAF9', cat_household: '#CDEFE7', cat_personal_care: '#D5ECE4', cat_baby: '#F8D9E6', cat_other: '#F3E4D4',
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
  [/\b(ice ?cream|kulfi|gelato)\b/i, 'icecream'],
  [/\b(jam|jelly|marmalade|spread)\b/i, 'jam'],
  [/\b(tomato ketchup|ketchup|sauce|mayonnaise|mayo|chutney)\b/i, 'sauce'],
  [/\b(toothpaste|colgate|pepsodent|tooth paste)\b/i, 'toothpaste'],
  [/\b(cotton buds?|ear ?buds?|q-?tips?|cotton)\b/i, 'cottonbuds'],
  [/\b(garbage bags?|trash bags?|bin bags?|dustbin bags?)\b/i, 'garbagebag'],
  [/\b(tissues?|napkins?|toilet paper|toilet roll|kitchen roll)\b/i, 'tissue'],
  [/\b(razors?|shaving|blades?)\b/i, 'razor'],
  [/\b(batter(y|ies)|cells?)\b/i, 'batteries'],
  [/\b(watermelon|tarbuj|melon|muskmelon)\b/i, 'watermelon'],
  [/\b(coconut|nariyal|copra)\b/i, 'coconut'],
  [/\b(cucumbers?|kheera|cuke)\b/i, 'cucumber'],
  [/\b(cauliflower|gobi|gobhi|broccoli)\b/i, 'cauliflower'],
  [/\b(cabbage|patta gobi|lettuce)\b/i, 'cabbage'],
  [/\b(brinjal|eggplant|aubergine|baingan)\b/i, 'brinjal'],
  [/\b(beans|french beans|green beans|peas|matar|drumsticks?|okra|bhindi|ladyfinger)\b/i, 'beans'],
  [/\b(garlic|lehsun)\b/i, 'garlic'],
  [/\b(ginger|adrak)\b/i, 'ginger'],
  [/\b(oranges?|santra|kinnow|mosambi|sweet lime)\b/i, 'orange'],
  [/\b(grapes?|angoor|raisins?)\b/i, 'grapes'],
  [/\b(sugar|cheeni|jaggery|gur)\b/i, 'sugar'],
  [/\b(salt|namak)\b/i, 'salt'],
  [/\b(noodles?|maggi|ramen|vermicelli|seviyan)\b/i, 'noodles'],
  [/\b(pasta|macaroni|penne|spaghetti)\b/i, 'pasta'],
  [/\b(honey|shahad)\b/i, 'honey'],
  [/\b(mineral water|drinking water|water bottle|water|bisleri|aquafina)\b/i, 'water'],
  [/\b(cold ?drinks?|coke|coca ?cola|pepsi|sprite|fanta|thums up|limca|soft drinks?|energy drink)\b/i, 'colddrink'],
  [/\b(chocolates?|choco|candy|candies|toffee|kitkat|dairy milk|cadbury)\b/i, 'chocolate'],
  [/\b(popcorn|makhana)\b/i, 'popcorn'],
  [/\b(nuts?|almonds?|badam|cashews?|kaju|peanuts?|groundnuts?|walnuts?|pistachios?|pista|dry ?fruits?)\b/i, 'nuts'],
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
