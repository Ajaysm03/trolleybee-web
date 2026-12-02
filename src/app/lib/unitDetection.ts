import type { ParsedItem, DictionaryEntry, ItemCategory } from './types';
import { CATEGORY_ICONS } from './types';

// ===== Layer 1: Item Dictionary =====
const ITEM_DICTIONARY: Record<string, DictionaryEntry> = {
  milk: { canonical_name: 'milk', default_quantity: 1, default_unit: 'liter', allowed_units: ['liter', 'ml', 'pack', 'bottle'], synonyms: { en: ['milk'], ml: ['പാൽ'], hi: ['दूध', 'doodh'], ta: ['பால்'], te: ['పాలు'], kn: ['ಹಾಲು'] }, category: 'dairy' },
  rice: { canonical_name: 'rice', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'bag'], synonyms: { en: ['rice', 'basmati', 'basmati rice'], ml: ['അരി'], hi: ['चावल', 'chawal'], ta: ['அரிசி'], te: ['బియ్ం'], kn: ['ಅಕ್ಕಿ'] }, category: 'grains' },
  eggs: { canonical_name: 'eggs', default_quantity: 12, default_unit: 'pieces', allowed_units: ['pieces', 'dozen', 'pack'], synonyms: { en: ['eggs', 'egg'], ml: ['മുട്ട'], hi: ['अंडे', 'ande', 'anda'], ta: ['முட்டை'], te: ['గుడ్లు'], kn: ['ಮೊಟ್ಟೆ'] }, category: 'dairy' },
  onion: { canonical_name: 'onion', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pieces'], synonyms: { en: ['onion', 'onions'], ml: ['ഉള്ളി', 'സവോള'], hi: ['प्याज', 'pyaaz'], ta: ['வெங்காயம்'], te: ['ఉల్లిపాయ'], kn: ['ಈರುಳ್ಳಿ'] }, category: 'vegetables' },
  tomato: { canonical_name: 'tomato', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pieces'], synonyms: { en: ['tomato', 'tomatoes'], ml: ['തക്കാളി'], hi: ['टमाटर', 'tamatar'], ta: ['தக்காளி'], te: ['టమాటా'], kn: ['ಟೊಮೇಟೊ'] }, category: 'vegetables' },
  potato: { canonical_name: 'potato', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pieces'], synonyms: { en: ['potato', 'potatoes'], ml: ['ഉരുളക്കിഴങ്ങ്'], hi: ['आलू', 'aloo'], ta: ['உருளைக்கிழங்கு'], te: ['బంగాళాదుంప'], kn: ['ಆಲೂಗಡ್ಡೆ'] }, category: 'vegetables' },
  chicken: { canonical_name: 'chicken', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pieces'], synonyms: { en: ['chicken'], ml: ['ചിക്കൻ', 'കോഴി'], hi: ['चिकन', 'murgi'], ta: ['கோழி'], te: ['చికెన్', 'కోడి'], kn: ['ಚಿಕನ್', 'ಕೋಳಿ'] }, category: 'meat' },
  sugar: { canonical_name: 'sugar', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pack'], synonyms: { en: ['sugar'], ml: ['പഞ്ചസാര'], hi: ['चीनी', 'cheeni', 'shakkar'], ta: ['சர்க்கரை'], te: ['చక్కెర'], kn: ['ಸಕ್ಕರೆ'] }, category: 'grains' },
  salt: { canonical_name: 'salt', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pack'], synonyms: { en: ['salt'], ml: ['ഉപ്പ്'], hi: ['नमक', 'namak'], ta: ['உப்பு'], te: ['ఉప్పు'], kn: ['ಉಪ್ಪು'] }, category: 'spices' },
  oil: { canonical_name: 'oil', default_quantity: 1, default_unit: 'liter', allowed_units: ['liter', 'ml', 'bottle'], synonyms: { en: ['oil', 'cooking oil', 'vegetable oil', 'sunflower oil', 'coconut oil', 'olive oil'], ml: ['എണ്ണ'], hi: ['तेल', 'tel'], ta: ['எண்ணெய்'], te: ['నూనె'], kn: ['ಎಣ್ಣೆ'] }, category: 'grains' },
  bread: { canonical_name: 'bread', default_quantity: 1, default_unit: 'pack', allowed_units: ['pack', 'pieces'], synonyms: { en: ['bread'], ml: ['ബ്രെഡ്'], hi: ['ब्रेड', 'bread'], ta: ['ரொட்டி'], te: ['బ్రెడ్'], kn: ['ಬ್ರೆಡ್'] }, category: 'bakery' },
  butter: { canonical_name: 'butter', default_quantity: 1, default_unit: 'pack', allowed_units: ['pack', 'g', 'kg'], synonyms: { en: ['butter'], ml: ['വെണ്ണ'], hi: ['मक्खन', 'makhan'], ta: ['வெண்ணெய்'], te: ['వెన్న'], kn: ['ಬೆಣ್ಣೆ'] }, category: 'dairy' },
  cheese: { canonical_name: 'cheese', default_quantity: 1, default_unit: 'pack', allowed_units: ['pack', 'g', 'pieces'], synonyms: { en: ['cheese'], ml: ['ചീസ്'], hi: ['पनीर', 'cheese'], ta: ['சீஸ்'], te: ['చీజ్'], kn: ['ಚೀಸ್'] }, category: 'dairy' },
  yogurt: { canonical_name: 'yogurt', default_quantity: 1, default_unit: 'pack', allowed_units: ['pack', 'ml', 'liter'], synonyms: { en: ['yogurt', 'yoghurt', 'curd'], ml: ['തൈര്'], hi: ['दही', 'dahi'], ta: ['தயிர்'], te: ['పెరుగు'], kn: ['ಮೊಸರು'] }, category: 'dairy' },
  flour: { canonical_name: 'flour', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pack'], synonyms: { en: ['flour', 'atta', 'maida', 'wheat flour'], ml: ['മൈദ', 'ഗോതമ്പ്'], hi: ['आटा', 'atta', 'मैदा', 'maida'], ta: ['மாவு'], te: ['పిండి'], kn: ['ಹಿಟ್ಟು'] }, category: 'grains' },
  dal: { canonical_name: 'dal', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pack'], synonyms: { en: ['dal', 'daal', 'lentils', 'toor dal', 'moong dal', 'chana dal', 'urad dal'], ml: ['പരിപ്പ്'], hi: ['दाल', 'dal'], ta: ['பருப்பு'], te: ['పప్పు'], kn: ['ಬೇಳೆ'] }, category: 'grains' },
  tea: { canonical_name: 'tea', default_quantity: 1, default_unit: 'pack', allowed_units: ['pack', 'g', 'kg', 'box'], synonyms: { en: ['tea', 'tea leaves', 'tea bags'], ml: ['ചായ', 'ചായപ്പൊടി'], hi: ['चाय', 'chai'], ta: ['தேநீர்'], te: ['టీ'], kn: ['ಚಹಾ'] }, category: 'beverages' },
  coffee: { canonical_name: 'coffee', default_quantity: 1, default_unit: 'pack', allowed_units: ['pack', 'g', 'kg', 'bottle'], synonyms: { en: ['coffee', 'coffee powder'], ml: ['കാപ്പി'], hi: ['कॉफी', 'coffee'], ta: ['காபி'], te: ['కాఫీ'], kn: ['ಕಾಫಿ'] }, category: 'beverages' },
  banana: { canonical_name: 'banana', default_quantity: 1, default_unit: 'dozen', allowed_units: ['dozen', 'pieces', 'bunch'], synonyms: { en: ['banana', 'bananas'], ml: ['വാഴപ്പഴം', 'പഴം'], hi: ['केला', 'kela'], ta: ['வாழைப்பழம்'], te: ['అరటిపండు'], kn: ['ಬಾಳೆಹಣ್ಣು'] }, category: 'fruits' },
  apple: { canonical_name: 'apple', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'pieces'], synonyms: { en: ['apple', 'apples'], ml: ['ആപ്പിൾ'], hi: ['सेब', 'seb'], ta: ['ஆப்பிள்'], te: ['ఆపిల్'], kn: ['ಸೇಬು'] }, category: 'fruits' },
  garlic: { canonical_name: 'garlic', default_quantity: 250, default_unit: 'g', allowed_units: ['g', 'kg', 'pieces'], synonyms: { en: ['garlic'], ml: ['വെളുത്തുള്ളി'], hi: ['लह��ुन', 'lehsun'], ta: ['பூண்டு'], te: ['వెల్లుల్లి'], kn: ['ಬೆಳ್ಳುಳ್ಳಿ'] }, category: 'vegetables' },
  ginger: { canonical_name: 'ginger', default_quantity: 250, default_unit: 'g', allowed_units: ['g', 'kg', 'pieces'], synonyms: { en: ['ginger'], ml: ['ഇഞ്ചി'], hi: ['अदरक', 'adrak'], ta: ['இஞ்சி'], te: ['అల్లం'], kn: ['ಶುಂಠಿ'] }, category: 'vegetables' },
  carrot: { canonical_name: 'carrot', default_quantity: 500, default_unit: 'g', allowed_units: ['g', 'kg', 'pieces', 'bunch'], synonyms: { en: ['carrot', 'carrots'], ml: ['കാരറ്റ്'], hi: ['गाजर', 'gajar'], ta: ['கேரட்'], te: ['క్యారెట్'], kn: ['ಕ್ಯಾರೆಟ್'] }, category: 'vegetables' },
  cucumber: { canonical_name: 'cucumber', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'pieces'], synonyms: { en: ['cucumber', 'cucumbers'], ml: ['വെള്ളരി'], hi: ['खीरा', 'kheera'], ta: ['வெள்ளரிக்காய்'], te: ['దోసకాయ'], kn: ['ಸೌತೆಕಾಯಿ'] }, category: 'vegetables' },
  spinach: { canonical_name: 'spinach', default_quantity: 1, default_unit: 'bunch', allowed_units: ['bunch', 'g', 'kg', 'pack'], synonyms: { en: ['spinach', 'palak'], ml: ['ചീര'], hi: ['पालक', 'palak'], ta: ['கீரை'], te: ['పాలకూర'], kn: ['ಪಾಲಕ್'] }, category: 'vegetables' },
  fish: { canonical_name: 'fish', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pieces'], synonyms: { en: ['fish'], ml: ['മീൻ'], hi: ['मछली', 'machli'], ta: ['மீன்'], te: ['చేప'], kn: ['ಮೀನು'] }, category: 'seafood' },
  paneer: { canonical_name: 'paneer', default_quantity: 200, default_unit: 'g', allowed_units: ['g', 'kg', 'pack'], synonyms: { en: ['paneer', 'cottage cheese'], ml: ['പനീർ'], hi: ['पनीर', 'paneer'], ta: ['பனீர்'], te: ['పనీర్'], kn: ['ಪನೀರ್'] }, category: 'dairy' },
  coconut: { canonical_name: 'coconut', default_quantity: 2, default_unit: 'pieces', allowed_units: ['pieces'], synonyms: { en: ['coconut', 'coconuts'], ml: ['തേങ്ങ', 'നാളികേരം'], hi: ['नारियल', 'nariyal'], ta: ['தேங்காய்'], te: ['కొబ్బరి'], kn: ['ತೆಂಗಿನಕಾಯಿ'] }, category: 'vegetables' },
  lemon: { canonical_name: 'lemon', default_quantity: 6, default_unit: 'pieces', allowed_units: ['pieces', 'kg'], synonyms: { en: ['lemon', 'lemons', 'lime', 'limes'], ml: ['ചെറുനാരങ്ങ', 'നാരങ്ങ'], hi: ['नींबू', 'nimbu'], ta: ['எலுமிச்சை'], te: ['నిమ్మకాయ'], kn: ['ನಿಂಬೆ'] }, category: 'fruits' },
  soap: { canonical_name: 'soap', default_quantity: 1, default_unit: 'pieces', allowed_units: ['pieces', 'pack'], synonyms: { en: ['soap', 'bath soap'], ml: ['സോപ്പ്'], hi: ['साबुन', 'sabun'], ta: ['சோப்பு'], te: ['సబ్బు'], kn: ['ಸೋಪು'] }, category: 'personal_care' },
  detergent: { canonical_name: 'detergent', default_quantity: 1, default_unit: 'kg', allowed_units: ['kg', 'g', 'pack', 'bottle'], synonyms: { en: ['detergent', 'washing powder', 'surf'], ml: ['ഡിറ്റർജന്റ്'], hi: ['डिटर्जेंट', 'surf'], ta: ['டிடர்ஜென்ட்'], te: ['డిటర్జెంట్'], kn: ['ಡಿಟರ್ಜೆಂಟ್'] }, category: 'household' },
  toothpaste: { canonical_name: 'toothpaste', default_quantity: 1, default_unit: 'pieces', allowed_units: ['pieces', 'pack'], synonyms: { en: ['toothpaste'], ml: ['ടൂത്ത്‌പേസ്റ്റ്'], hi: ['टूथपेस्ट'], ta: ['பற்பசை'], te: ['టూత్‌పేస్ట్'], kn: ['ಟೂಥ್‌पೇಸ್ಟ್'] }, category: 'personal_care' },
  water: { canonical_name: 'water', default_quantity: 1, default_unit: 'bottle', allowed_units: ['bottle', 'liter', 'can', 'pack'], synonyms: { en: ['water', 'mineral water', 'drinking water'], ml: ['വെള്ളം'], hi: ['पानी', 'paani'], ta: ['தண்ணீர்'], te: ['నీరు'], kn: ['ನೀರು'] }, category: 'beverages' },
  capsicum: { canonical_name: 'capsicum', default_quantity: 250, default_unit: 'g', allowed_units: ['g', 'kg', 'pieces'], synonyms: { en: ['capsicum', 'bell pepper', 'green pepper'], ml: ['കാപ്സിക്കം'], hi: ['शिमला मिर्च'], ta: ['குடைமிளகாய்'], te: ['క్యాప్సికం'], kn: ['ದೊಣ್ಣೆ ಮೆಣಸಿನಕಾಯಿ'] }, category: 'vegetables' },
  shrimp: { canonical_name: 'shrimp', default_quantity: 500, default_unit: 'g', allowed_units: ['g', 'kg'], synonyms: { en: ['shrimp', 'prawns'], ml: ['ചെമ്മീൻ'], hi: ['झींगा'], ta: ['இறால்'], te: ['రొయ్యలు'], kn: ['ಸೀಗಡಿ'] }, category: 'seafood' },
  curd: { canonical_name: 'curd', default_quantity: 500, default_unit: 'ml', allowed_units: ['ml', 'liter', 'pack'], synonyms: { en: ['curd'], ml: ['തൈര്'], hi: ['दही'], ta: ['தயிர்'], te: ['పెరుగు'], kn: ['ಮೊಸರು'] }, category: 'dairy' },
};

// Build a reverse lookup from all synonyms
function buildSynonymMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const [key, entry] of Object.entries(ITEM_DICTIONARY)) {
    map.set(key, key);
    for (const synonyms of Object.values(entry.synonyms)) {
      for (const syn of synonyms) {
        map.set(syn.toLowerCase(), key);
      }
    }
  }
  return map;
}

const synonymMap = buildSynonymMap();

// ===== Layer 2: Regex Parsing =====
const UNIT_PATTERNS: Array<{ pattern: RegExp; unit: string }> = [
  { pattern: /(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilogram(?:s)?)\b/i, unit: 'kg' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:grams?|gms?|g)\b/i, unit: 'g' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:liters?|litres?|ltrs?|l)\b/i, unit: 'liter' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:ml|milliliters?|millilitres?)\b/i, unit: 'ml' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:pieces?|pcs?|nos?|numbers?)\b/i, unit: 'pieces' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:packs?|packets?|pkts?)\b/i, unit: 'pack' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:bottles?|btls?)\b/i, unit: 'bottle' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:dozens?|dz)\b/i, unit: 'dozen' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:bunch(?:es)?)\b/i, unit: 'bunch' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:cans?)\b/i, unit: 'can' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:box(?:es)?)\b/i, unit: 'box' },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:bags?)\b/i, unit: 'bag' },
];

// Pattern: "X kilos of Y", "X kg Y", "X Y"
const QUANTITY_FIRST = /^(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilogram(?:s)?|grams?|gms?|g|liters?|litres?|ltrs?|l|ml|milliliters?|pieces?|pcs?|nos?|packs?|packets?|bottles?|dozens?|bunch(?:es)?|cans?|box(?:es)?|bags?)\s*(?:of\s+)?(.+)/i;
const QUANTITY_LAST = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilogram(?:s)?|grams?|gms?|g|liters?|litres?|ltrs?|l|ml|milliliters?|pieces?|pcs?|nos?|packs?|packets?|bottles?|dozens?|bunch(?:es)?|cans?|box(?:es)?|bags?)?$/i;
const JUST_NUMBER = /^(\d+(?:\.\d+)?)\s+(.+)/;
const NUMBER_AFTER = /^(.+?)\s+(\d+(?:\.\d+)?)$/;

function regexParse(text: string): { quantity?: number; unit?: string; name: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Check for unit patterns first
  for (const { pattern, unit } of UNIT_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match) {
      const quantity = parseFloat(match[1]);
      // Remove the matched part to get the item name
      const name = trimmed.replace(pattern, '').replace(/\s*(?:of\s+)?/i, '').trim();
      if (name) {
        return { quantity, unit, name };
      }
    }
  }

  // "2kg rice" or "2 kilos of rice"
  const qFirst = trimmed.match(QUANTITY_FIRST);
  if (qFirst) {
    const qty = parseFloat(qFirst[1]);
    const unitText = trimmed.match(/\d+(?:\.\d+)?\s*([a-zA-Z]+)/)?.[1] || '';
    const unit = normalizeUnit(unitText);
    return { quantity: qty, unit, name: qFirst[2].trim() };
  }

  // "rice 2kg"
  const qLast = trimmed.match(QUANTITY_LAST);
  if (qLast) {
    const qty = parseFloat(qLast[2]);
    const afterNum = trimmed.match(/\d+(?:\.\d+)?\s*([a-zA-Z]*)/);
    const unit = afterNum?.[1] ? normalizeUnit(afterNum[1]) : undefined;
    return { quantity: qty, unit: unit || undefined, name: qLast[1].trim() };
  }

  // "5 onions" - number then item
  const justNum = trimmed.match(JUST_NUMBER);
  if (justNum) {
    return { quantity: parseFloat(justNum[1]), name: justNum[2].trim() };
  }

  // "onions 5"
  const numAfter = trimmed.match(NUMBER_AFTER);
  if (numAfter) {
    return { quantity: parseFloat(numAfter[2]), name: numAfter[1].trim() };
  }

  return { name: trimmed };
}

function normalizeUnit(text: string): string {
  const lower = text.toLowerCase().trim();
  const map: Record<string, string> = {
    kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
    g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g',
    l: 'liter', ltr: 'liter', ltrs: 'liter', liter: 'liter', liters: 'liter', litre: 'liter', litres: 'liter',
    ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml',
    pc: 'pieces', pcs: 'pieces', piece: 'pieces', pieces: 'pieces', no: 'pieces', nos: 'pieces', number: 'pieces', numbers: 'pieces',
    pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack', pkt: 'pack', pkts: 'pack',
    bottle: 'bottle', bottles: 'bottle', btl: 'bottle', btls: 'bottle',
    dozen: 'dozen', dozens: 'dozen', dz: 'dozen',
    bunch: 'bunch', bunches: 'bunch',
    can: 'can', cans: 'can',
    box: 'box', boxes: 'box',
    bag: 'bag', bags: 'bag',
  };
  return map[lower] || lower;
}

// ===== Main Parse Function =====
// Words that join items, e.g. "rice and milk". Besides English we accept the
// spoken connectors for Hindi (और), Malayalam (ഉം — only as a standalone word;
// it is usually a suffix, which is too risky to split on), Tamil (மற்றும்),
// Telugu (మరియు) and Kannada (ಮತ್ತು).
const ITEM_SEPARATORS = /\s+(?:and|&|और|ഉം|மற்றும்|మరియు|ಮತ್ತು)\s+|[,;،।]\s*/giu;

export function parseGroceryInput(input: string): ParsedItem[] {
  const parts = input.split(ITEM_SEPARATORS).map(s => s.trim()).filter(Boolean);

  return parts
    .map(part => parseSingleItem(part))
    // Drop parts that were only filler words ("please", "add", ...).
    .filter(item => item.name.trim() !== '');
}

/** Units we can convert between (factor = how many of the base unit). */
const UNIT_CONVERSIONS: Record<string, { base: string; factor: number }> = {
  g: { base: 'g', factor: 1 },
  kg: { base: 'g', factor: 1000 },
  ml: { base: 'ml', factor: 1 },
  liter: { base: 'ml', factor: 1000 },
};

/**
 * Fit a typed quantity+unit to an item's allowed units without changing the
 * real amount: "500 g" of something sold in kg becomes 0.5 kg. If no allowed
 * unit is convertible, keep what the user typed — never keep the number but
 * swap the unit (that would turn 500 g into 500 kg).
 */
export function convertToAllowedUnit(
  quantity: number,
  unit: string,
  allowedUnits: string[]
): { quantity: number; unit: string } {
  if (allowedUnits.includes(unit)) return { quantity, unit };
  const from = UNIT_CONVERSIONS[unit];
  if (from) {
    for (const target of allowedUnits) {
      const to = UNIT_CONVERSIONS[target];
      if (to && to.base === from.base) {
        const converted = (quantity * from.factor) / to.factor;
        return { quantity: Math.round(converted * 1000) / 1000, unit: target };
      }
    }
  }
  return { quantity, unit };
}

function parseSingleItem(text: string): ParsedItem {
  const cleaned = cleanInput(text);

  // Try regex parsing first to extract quantity/unit
  const regexResult = regexParse(cleaned);
  const itemText = regexResult?.name || cleaned;

  // Layer 1: Dictionary lookup
  const dictEntry = lookupDictionary(itemText);

  if (dictEntry) {
    let quantity = regexResult?.quantity ?? dictEntry.default_quantity;
    let unit = dictEntry.default_unit;

    if (regexResult?.unit) {
      // The user typed a unit: convert it to an allowed one, or keep theirs.
      ({ quantity, unit } = convertToAllowedUnit(quantity, regexResult.unit, dictEntry.allowed_units));
    } else if (
      regexResult?.quantity != null &&
      Number.isInteger(regexResult.quantity) &&
      regexResult.quantity >= 1 &&
      dictEntry.allowed_units.includes('pieces')
    ) {
      // A plain whole-number count is a count of pieces:
      // "5 onions" → 5 pieces, "1 onion" → 1 piece (not 1 kg).
      unit = 'pieces';
    }

    return {
      name: dictEntry.canonical_name,
      canonical_name: dictEntry.canonical_name,
      quantity,
      unit,
      category: dictEntry.category,
      source: 'dictionary',
    };
  }

  // Layer 2: Regex result only (no dictionary match)
  if (regexResult) {
    return {
      name: regexResult.name,
      canonical_name: regexResult.name.toLowerCase(),
      quantity: regexResult.quantity ?? 1,
      unit: regexResult.unit || 'pieces',
      category: 'other',
      source: 'regex',
    };
  }

  // Fallback: manual/unknown item
  return {
    name: cleaned,
    canonical_name: cleaned.toLowerCase(),
    quantity: 1,
    unit: 'pieces',
    category: 'other',
    source: 'manual',
  };
}

function lookupDictionary(text: string): DictionaryEntry | null {
  const lower = text.toLowerCase().trim();

  // Direct match
  if (ITEM_DICTIONARY[lower]) return ITEM_DICTIONARY[lower];

  // Synonym match
  const canonical = synonymMap.get(lower);
  if (canonical && ITEM_DICTIONARY[canonical]) return ITEM_DICTIONARY[canonical];

  // Plural handling: remove trailing 's'
  if (lower.endsWith('s')) {
    const singular = lower.slice(0, -1);
    if (ITEM_DICTIONARY[singular]) return ITEM_DICTIONARY[singular];
    const canonicalSingular = synonymMap.get(singular);
    if (canonicalSingular && ITEM_DICTIONARY[canonicalSingular]) return ITEM_DICTIONARY[canonicalSingular];
  }

  return null;
}

function cleanInput(text: string): string {
  // Remove filler words
  const fillers = /\b(please|add|get|buy|need|want|some|the|a|an|i want|i need|can you|could you)\b/gi;
  return text.replace(fillers, '').replace(/\s+/g, ' ').trim();
}

export function getAllUnits(): string[] {
  return ['kg', 'g', 'liter', 'ml', 'pieces', 'pack', 'bottle', 'dozen', 'bunch', 'can', 'box', 'bag'];
}

export function getDictionaryEntry(canonicalName: string): DictionaryEntry | undefined {
  return ITEM_DICTIONARY[canonicalName.toLowerCase()];
}

// ===== Item Icon Resolution =====
// Tier 1: Exact canonical_name → emoji
const ITEM_ICONS: Record<string, string> = {
  // Dairy
  milk: '🥛',
  eggs: '🥚',
  butter: '🧈',
  cheese: '🧀',
  yogurt: '🥛',
  curd: '🥛',
  paneer: '🧀',
  cream: '🥛',
  ghee: '🧈',

  // Grains & Staples
  rice: '🍚',
  flour: '🌾',
  sugar: '🍚',
  salt: '🧂',
  oil: '🫒',
  dal: '🫘',
  oats: '🥣',
  pasta: '🍝',
  noodles: '🍝',
  cereal: '🥣',
  quinoa: '🌾',
  couscous: '🌾',
  barley: '🌾',

  // Vegetables
  onion: '🧅',
  tomato: '🍅',
  potato: '🥔',
  garlic: '🧄',
  ginger: '🫚',
  carrot: '🥕',
  cucumber: '🥒',
  spinach: '🥬',
  capsicum: '🫑',
  broccoli: '🥦',
  corn: '🌽',
  mushroom: '🍄',
  eggplant: '🍆',
  brinjal: '🍆',
  lettuce: '🥬',
  cabbage: '🥬',
  peas: '🫛',
  beans: '🫘',
  beetroot: '🫒',
  radish: '🫚',
  pumpkin: '🎃',
  sweet_potato: '🍠',
  coconut: '🥥',
  avocado: '🥑',
  olive: '🫒',
  chili: '🌶️',
  green_chili: '🌶️',
  coriander: '🌿',
  mint: '🌿',
  curry_leaves: '🍃',

  // Fruits
  banana: '🍌',
  apple: '🍎',
  lemon: '🍋',
  orange: '🍊',
  mango: '🥭',
  grape: '🍇',
  grapes: '🍇',
  watermelon: '🍉',
  strawberry: '🍓',
  cherry: '🍒',
  peach: '🍑',
  pear: '🍐',
  pineapple: '🍍',
  kiwi: '🥝',
  papaya: '🍈',
  pomegranate: '🫐',
  blueberry: '🫐',
  guava: '🍈',
  fig: '🫐',
  dates: '🌴',
  raisin: '🍇',
  raisins: '🍇',

  // Meat & Poultry
  chicken: '🍗',
  mutton: '🍖',
  lamb: '🍖',
  beef: '🥩',
  pork: '🥓',
  bacon: '🥓',
  sausage: '🌭',
  ham: '🥓',
  turkey: '🦃',
  duck: '🦆',
  egg: '🥚',

  // Seafood
  fish: '🐟',
  shrimp: '🦐',
  prawns: '🦐',
  crab: '🦀',
  lobster: '🦞',
  squid: '🦑',
  tuna: '🐟',
  salmon: '🐟',
  sardine: '🐟',
  mackerel: '🐟',

  // Beverages
  tea: '🍵',
  coffee: '☕',
  water: '💧',
  juice: '🧃',
  soda: '🥤',
  cola: '🥤',
  beer: '🍺',
  wine: '🍷',
  lassi: '🥛',
  buttermilk: '🥛',
  milkshake: '🥛',
  smoothie: '🥤',
  lemonade: '🍋',
  coconut_water: '🥥',

  // Bakery
  bread: '🍞',
  cake: '🎂',
  cookie: '🍪',
  cookies: '🍪',
  biscuit: '🍪',
  biscuits: '🍪',
  donut: '🍩',
  muffin: '🧁',
  croissant: '🥐',
  bagel: '🥯',
  pizza: '🍕',
  pie: '🥧',
  roti: '🫓',
  naan: '🫓',
  chapati: '🫓',
  paratha: '🫓',
  pav: '🍞',

  // Snacks
  chips: '🍿',
  popcorn: '🍿',
  chocolate: '🍫',
  candy: '🍬',
  nuts: '🥜',
  peanut: '🥜',
  peanuts: '🥜',
  almond: '🥜',
  almonds: '🥜',
  cashew: '🥜',
  cashews: '🥜',
  walnut: '🥜',
  walnuts: '🥜',
  ice_cream: '🍦',

  // Spices & Condiments
  pepper: '🌶️',
  turmeric: '🟡',
  cinnamon: '🫚',
  cumin: '🌿',
  mustard: '🟡',
  ketchup: '🍅',
  sauce: '🫙',
  vinegar: '🫙',
  honey: '🍯',
  jam: '🫙',
  pickle: '🫙',
  chutney: '🫙',
  mayonnaise: '🫙',

  // Household
  soap: '🧼',
  detergent: '🧴',
  shampoo: '🧴',
  conditioner: '🧴',
  toothpaste: '🪥',
  toothbrush: '🪥',
  tissue: '🧻',
  napkin: '🧻',
  sponge: '🧽',
  bleach: '🧴',
  candle: '🕯️',
  matchbox: '🔥',
  bulb: '💡',
  battery: '🔋',
  trash_bag: '🗑️',
  foil: '🫕',
  cling_wrap: '🫕',

  // Personal Care
  lotion: '🧴',
  sunscreen: '🧴',
  deodorant: '🧴',
  razor: '🪒',
  cotton: '🏥',
  bandaid: '🩹',
  medicine: '💊',
  vitamins: '💊',

  // Baby
  diaper: '👶',
  diapers: '👶',
  baby_food: '👶',
  formula: '🍼',

  // Frozen
  ice: '🧊',
  frozen_peas: '🫛',
  frozen_corn: '🌽',
};

// Tier 2: Keyword patterns → emoji (checked in order, first match wins)
// Each entry: [keywords array, emoji]
// Keywords are matched as whole words (an optional plural "s"/"es" is allowed),
// so "steak" doesn't match "tea" and "pineapple" isn't checked against "apple" by accident.
const KEYWORD_ICONS: Array<[string[], string]> = [
  // Be specific first, then general
  [['dark chocolate', 'milk chocolate', 'white chocolate', 'chocolate'], '🍫'],
  [['ice cream', 'icecream', 'gelato', 'kulfi'], '🍦'],
  [['sweet potato', 'yam'], '🍠'],
  [['coconut water'], '🥥'],
  [['green chili', 'green chilli', 'red chili', 'red chilli', 'chili', 'chilli', 'mirchi'], '🌶️'],
  [['bell pepper', 'green pepper', 'red pepper', 'yellow pepper'], '🫑'],
  [['peanut butter'], '🥜'],
  [['olive oil', 'coconut oil', 'sesame oil', 'mustard oil'], '🫒'],
  [['basmati rice', 'brown rice', 'jasmine rice', 'fried rice'], '🍚'],
  [['wheat flour', 'rice flour', 'maida', 'atta', 'besan'], '🌾'],
  [['chicken breast', 'chicken thigh', 'chicken wing', 'chicken leg', 'chicken tikka', 'tandoori chicken'], '🍗'],
  [['minced meat', 'ground beef', 'keema', 'mince'], '🥩'],
  [['fish fillet', 'fish curry'], '🐟'],
  [['toor dal', 'moong dal', 'chana dal', 'urad dal', 'masoor dal'], '🫘'],
  [['pasta sauce', 'tomato sauce', 'soy sauce', 'hot sauce', 'chili sauce'], '🫙'],
  [['baby food', 'baby cereal', 'baby milk'], '👶'],
  [['trash bag', 'garbage bag', 'bin bag'], '🗑️'],
  [['cling wrap', 'cling film', 'aluminium foil', 'aluminum foil', 'foil'], '🫕'],
  [['cotton balls', 'cotton pads'], '🏥'],
  // General keywords (less specific, checked later)
  [['mushroom'], '🍄'],
  [['pasta', 'spaghetti', 'macaroni', 'penne', 'fusilli', 'noodle', 'noodles', 'maggi', 'ramen', 'hakka'], '🍝'],
  [['chocolate'], '🍫'],
  [['cookie', 'biscuit', 'cracker', 'rusk'], '🍪'],
  [['cake', 'pastry', 'brownie'], '🎂'],
  [['donut', 'doughnut'], '🍩'],
  [['pizza'], '🍕'],
  [['burger'], '🍔'],
  [['sandwich', 'wrap', 'sub'], '🌯'],
  [['samosa', 'pakora', 'vada', 'bhaji', 'dumpling', 'momo'], '🥟'],
  [['idli', 'dosa', 'uttapam'], '🫓'],
  [['biryani', 'pulao', 'fried rice', 'khichdi'], '🍚'],
  [['pickle', 'achar'], '🫙'],
  [['honey'], '🍯'],
  [['jam', 'jelly', 'marmalade', 'preserve'], '🫙'],
  [['juice', 'squash', 'concentrate', 'tang'], '🧃'],
  [['soda', 'cola', 'pepsi', 'coke', 'sprite', 'fanta', 'limca', 'thums up'], '🥤'],
  [['tea', 'chai'], '🍵'],
  [['coffee', 'espresso', 'cappuccino', 'latte'], '☕'],
  [['corn', 'maize'], '🌽'],
  [['broccoli'], '🥦'],
  [['avocado'], '🥑'],
  [['mango', 'aam'], '🥭'],
  [['grape'], '🍇'],
  [['strawberry'], '🍓'],
  [['watermelon'], '🍉'],
  [['orange', 'mosambi', 'clementine', 'tangerine'], '🍊'],
  [['pineapple'], '🍍'],
  [['coconut', 'nariyal'], '🥥'],
  [['lemon', 'lime', 'nimbu'], '🍋'],
  [['banana', 'kela', 'plantain'], '🍌'],
  [['apple', 'seb'], '🍎'],
  [['peach', 'nectarine', 'plum', 'apricot'], '🍑'],
  [['pear', 'nashpati'], '🍐'],
  [['cherry'], '🍒'],
  [['kiwi'], '🥝'],
  [['fig', 'anjeer'], '🫐'],
  [['dates', 'khajur', 'khajoor'], '🌴'],
  [['raisin', 'kishmish'], '🍇'],
  [['nut', 'almond', 'cashew', 'walnut', 'pistachio', 'badam', 'kaju'], '🥜'],
  [['chips', 'crisps', 'wafer', 'kurkure', 'lays'], '🍿'],
  [['popcorn'], '🍿'],
  [['candy', 'toffee', 'lollipop', 'sweet'], '🍬'],
  [['mutton', 'lamb', 'goat meat'], '🍖'],
  [['beef', 'steak'], '🥩'],
  [['pork', 'bacon', 'ham', 'salami'], '🥓'],
  [['sausage', 'frankfurter', 'hot dog'], '🌭'],
  [['turkey'], '🦃'],
  [['prawn', 'shrimp', 'jhinga', 'jheenga'], '🦐'],
  [['crab'], '🦀'],
  [['lobster'], '🦞'],
  [['squid', 'calamari', 'octopus'], '🦑'],
  [['fish', 'salmon', 'tuna', 'sardine', 'mackerel', 'pomfret', 'hilsa', 'rohu', 'surmai'], '🐟'],
  [['egg'], '🥚'],
  [['milk', 'doodh'], '🥛'],
  [['butter', 'makhan'], '🧈'],
  [['cheese', 'cheddar', 'mozzarella', 'parmesan'], '🧀'],
  [['yogurt', 'yoghurt', 'curd', 'dahi'], '🥛'],
  [['paneer', 'cottage cheese', 'tofu'], '🧀'],
  [['cream', 'malai'], '🥛'],
  [['ghee'], '🧈'],
  [['onion', 'pyaaz', 'shallot'], '🧅'],
  [['tomato', 'tamatar'], '🍅'],
  [['potato', 'aloo'], '🥔'],
  [['garlic', 'lehsun'], '🧄'],
  [['ginger', 'adrak'], '🫚'],
  [['carrot', 'gajar'], '🥕'],
  [['cucumber', 'kheera', 'kakdi'], '🥒'],
  [['spinach', 'palak', 'saag'], '🥬'],
  [['capsicum'], '🫑'],
  [['cabbage', 'gobi', 'cauliflower'], '🥬'],
  [['lettuce', 'salad'], '🥬'],
  [['eggplant', 'brinjal', 'aubergine', 'baingan'], '🍆'],
  [['peas', 'matar'], '🫛'],
  [['beans', 'rajma'], '🫘'],
  [['pumpkin', 'kaddu', 'lauki', 'gourd'], '🎃'],
  [['rice', 'chawal'], '🍚'],
  [['bread', 'pav', 'bun'], '🍞'],
  [['roti', 'chapati', 'naan', 'paratha', 'phulka', 'kulcha'], '🫓'],
  [['oil', 'tel'], '🫒'],
  [['salt', 'namak'], '🧂'],
  [['sugar', 'cheeni', 'shakkar', 'gur', 'jaggery'], '🍚'],
  [['flour', 'atta', 'maida'], '🌾'],
  [['dal', 'daal', 'lentil'], '🫘'],
  [['turmeric', 'haldi'], '🟡'],
  [['pepper', 'kali mirch'], '🌶️'],
  [['cumin', 'jeera'], '🌿'],
  [['cinnamon', 'dalchini'], '🫚'],
  [['coriander', 'dhania', 'cilantro'], '🌿'],
  [['mint', 'pudina'], '🌿'],
  [['soap', 'sabun'], '🧼'],
  [['shampoo'], '🧴'],
  [['detergent', 'surf', 'washing'], '🧴'],
  [['toothpaste'], '🪥'],
  [['tissue', 'napkin', 'toilet paper'], '🧻'],
  [['sponge'], '🧽'],
  [['candle'], '🕯️'],
  [['diaper', 'nappy'], '👶'],
  [['medicine', 'tablet', 'capsule', 'syrup'], '💊'],
  [['vitamin'], '💊'],
  [['water', 'paani'], '💧'],
  [['ice'], '🧊'],
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Pre-compiled whole-word matchers for KEYWORD_ICONS (letters, marks and digits in any script count as word characters).
const KEYWORD_MATCHERS: Array<[RegExp, string]> = KEYWORD_ICONS.map(([keywords, icon]) => [
  new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(?:${keywords.map(escapeRegExp).join('|')})(?:e?s)?(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'u'),
  icon,
]);

/**
 * Three-tier item icon resolution:
 * 1. Exact match on canonical_name
 * 2. Keyword detection in canonical_name + display_name
 * 3. Category fallback
 */
export function getItemIcon(
  canonicalName: string,
  displayName: string,
  category: ItemCategory
): string {
  const canonical = canonicalName.toLowerCase().trim();
  const display = displayName.toLowerCase().trim();

  // Tier 1: Exact canonical_name match
  if (ITEM_ICONS[canonical]) {
    return ITEM_ICONS[canonical];
  }

  // Also check without underscores / with spaces
  const canonicalNoUnderscore = canonical.replace(/_/g, ' ');
  for (const [key, icon] of Object.entries(ITEM_ICONS)) {
    if (key === canonicalNoUnderscore || key.replace(/_/g, ' ') === canonicalNoUnderscore) {
      return icon;
    }
  }

  // Tier 2: Keyword detection in both canonical_name and display_name
  const searchText = `${canonical} ${display}`;
  for (const [matcher, icon] of KEYWORD_MATCHERS) {
    if (matcher.test(searchText)) {
      return icon;
    }
  }

  // Tier 3: Category fallback
  return CATEGORY_ICONS[category] || '📦';
}