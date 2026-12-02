// ===== TrolleyBee Type Definitions =====

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  language: SupportedLanguage;
  theme_preference?: 'light' | 'dark' | 'system';
  family_group_id?: string;
  family_group_ids?: string[];
  role: 'admin' | 'member';
  created_at: string;
}

export interface FamilyGroup {
  id: string;
  name: string;
  created_by: string;
  invite_code: string;
  created_at: string;
}

export interface FamilyInvite {
  code: string;
  family_id: string;
  family_name: string;
  created_by: string;
  created_at: string;
  expires_at: string;
}

export interface GroceryList {
  id: string;
  name: string;
  family_group_id: string;
  is_archived: boolean;
  icon: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  item_count?: number;
  purchased_count?: number;
  member_ids?: string[];
  budget?: number | null;
}

export interface GroceryItem {
  id: string;
  list_id: string;
  canonical_name: string;
  display_name: string;
  quantity: number;
  unit: string;
  category: ItemCategory;
  brand?: string;
  price?: number;
  notes?: string;
  is_purchased: boolean;
  created_by: string;
  created_by_name?: string;
  purchased_by?: string;
  purchased_by_name?: string;
  created_at: string;
  purchased_at?: string;
  expires_at?: string; // ISO date string
}

export interface DictionaryEntry {
  canonical_name: string;
  default_quantity: number;
  default_unit: string;
  allowed_units: string[];
  synonyms: Record<string, string[]>;
  category: ItemCategory;
}

export type ItemCategory =
  | 'dairy'
  | 'grains'
  | 'vegetables'
  | 'fruits'
  | 'meat'
  | 'seafood'
  | 'beverages'
  | 'snacks'
  | 'spices'
  | 'bakery'
  | 'frozen'
  | 'household'
  | 'personal_care'
  | 'baby'
  | 'other';

export type SupportedLanguage = 'en' | 'ml' | 'ta' | 'te' | 'kn' | 'hi';

export interface ParsedItem {
  name: string;
  canonical_name: string;
  quantity: number;
  unit: string;
  category: ItemCategory;
  source: 'dictionary' | 'regex' | 'ai' | 'manual';
}

export interface ReceiptData {
  store_name?: string;
  date?: string;
  items: Array<{
    name: string;
    quantity: number;
    unit: string;
    price: number;
  }>;
  total?: number;
}

export const CATEGORY_ICONS: Record<ItemCategory, string> = {
  dairy: '🥛',
  grains: '🌾',
  vegetables: '🥕',
  fruits: '🍎',
  meat: '🥩',
  seafood: '🐟',
  beverages: '🥤',
  snacks: '🍿',
  spices: '🌶️',
  bakery: '🍞',
  frozen: '🧊',
  household: '🏠',
  personal_care: '🧴',
  baby: '👶',
  other: '📦',
};

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  dairy: 'Dairy',
  grains: 'Grains & Cereals',
  vegetables: 'Vegetables',
  fruits: 'Fruits',
  meat: 'Meat & Poultry',
  seafood: 'Seafood',
  beverages: 'Beverages',
  snacks: 'Snacks',
  spices: 'Spices & Condiments',
  bakery: 'Bakery',
  frozen: 'Frozen Foods',
  household: 'Household',
  personal_care: 'Personal Care',
  baby: 'Baby Products',
  other: 'Other',
};

export const LIST_ICONS = ['🏠', '🏢', '🎉', '🛒', '🍳', '🧹', '🎂', '📝', '💊', '🐾'];