import type { MenuItem } from '../types/ops';

export const MENU_CATALOG: MenuItem[] = [
  {
    id: 'cold-coffee',
    name: 'Cold Coffee',
    price: 130,
    category: 'Beverages',
    aliases: ['cold coffee', 'kold kofi', 'cold koffee', 'kold coffee', 'iced coffee'],
  },
  {
    id: 'peri-peri-fries',
    name: 'Peri-Peri Fries',
    price: 160,
    category: 'Snacks',
    aliases: ['peri-peri fries', 'peri peri fries', 'peri peri fry', 'periperi fries', 'peri fries'],
  },
  {
    id: 'paneer-roll',
    name: 'Paneer Roll',
    price: 110,
    category: 'Rolls',
    aliases: ['paneer roll', 'paneer rolls', 'panir roll', 'paneer rol', 'panir rol', 'kathi paneer'],
  },
  {
    id: 'brownie',
    name: 'Brownie',
    price: 120,
    category: 'Desserts',
    aliases: ['brownie', 'brauni', 'chocolate brownie', 'browny', 'choco brownie'],
  },
  {
    id: 'steamed-momos',
    name: 'Steamed Momos',
    price: 100,
    category: 'Snacks',
    aliases: ['steamed momos', 'steam momos', 'steamed momo', 'steam momo', 'momos', 'momo'],
  },
  {
    id: 'schezwan-fried-rice',
    name: 'Schezwan Fried Rice',
    price: 150,
    category: 'Mains',
    aliases: ['schezwan fried rice', 'shezwan fried rice', 'schezwan rice', 'shezwan rice', 'szechuan rice'],
  },
  {
    id: 'masala-chai',
    name: 'Masala Chai',
    price: 40,
    category: 'Beverages',
    aliases: ['masala chai', 'chai', 'cutting chai', 'adrak chai', 'tea'],
  },
  {
    id: 'bun-maska',
    name: 'Bun Maska',
    price: 50,
    category: 'Snacks',
    aliases: ['bun maska', 'maska bun', 'ban maska', 'butter bun'],
  },
  {
    id: 'veg-maggi',
    name: 'Veg Maggi',
    price: 80,
    category: 'Snacks',
    aliases: ['veg maggi', 'maggi', 'maggie', 'masala maggi'],
  },
  {
    id: 'cheese-sandwich',
    name: 'Cheese Sandwich',
    price: 110,
    category: 'Snacks',
    aliases: ['cheese sandwich', 'grilled cheese sandwich', 'cheez sandwich', 'sandwich'],
  },
];

export const HINDI_NUMBER_MAP: Record<string, number> = {
  ek: 1,
  one: 1,
  '1': 1,
  do: 2,
  two: 2,
  '2': 2,
  teen: 3,
  three: 3,
  '3': 3,
  chaar: 4,
  char: 4,
  four: 4,
  '4': 4,
  paanch: 5,
  panch: 5,
  five: 5,
  '5': 5,
  chhah: 6,
  chhe: 6,
  cheh: 6,
  six: 6,
  '6': 6,
  saat: 7,
  seven: 7,
  '7': 7,
  aath: 8,
  eight: 8,
  '8': 8,
  nau: 9,
  nine: 9,
  '9': 9,
  das: 10,
  ten: 10,
  '10': 10,
  half: 0.5,
  aadha: 0.5,
  full: 1,
};

export const MODIFIER_ALIASES: Array<{ patterns: string[]; normalized: string }> = [
  { patterns: ['less sugar', 'kam cheeni', 'kam chini', 'low sugar', 'no sugar'], normalized: 'Less Sugar' },
  { patterns: ['extra spicy', 'teekha', 'tikha', 'zyada teekha', 'spicy'], normalized: 'Extra Spicy' },
  { patterns: ['bina pyaaz', 'bina pyaz', 'no onion', 'without onion'], normalized: 'No Onion' },
  { patterns: ['jain', 'pure jain'], normalized: 'Jain' },
  { patterns: ['packing', 'pack kar', 'parcel pack'], normalized: 'Packing' },
  { patterns: ['extra cheese', 'zyada cheese'], normalized: 'Extra Cheese' },
  { patterns: ['no ice', 'bina baraf', 'less ice'], normalized: 'Less Ice' },
];

export const INGREDIENT_ALIASES: Record<string, string> = {
  doodh: 'Milk',
  milk: 'Milk',
  paneer: 'Paneer',
  cheeni: 'Sugar',
  sugar: 'Sugar',
  chai: 'Tea Leaves',
  coffee: 'Coffee Beans',
  butter: 'Amul Butter',
  bread: 'Sandwich Bread',
};

export const TABLE_CONTEXT_LIST = [
  'Table 1',
  'Table 2',
  'Table 3',
  'Table 4',
  'Table 5',
  'Table 6',
  'Table 7',
  'Table 8',
  'Parcel',
  'Zomato',
  'Swiggy',
];

export function buildWhisperDictionaryContext(): string[] {
  const terms = new Set<string>();
  for (const item of MENU_CATALOG) {
    terms.add(item.name);
    for (const alias of item.aliases) terms.add(alias);
  }
  for (const mod of MODIFIER_ALIASES) {
    terms.add(mod.normalized);
    for (const p of mod.patterns) terms.add(p);
  }
  for (const t of TABLE_CONTEXT_LIST) terms.add(t);
  for (const k of Object.keys(HINDI_NUMBER_MAP)) terms.add(k);
  return Array.from(terms);
}
