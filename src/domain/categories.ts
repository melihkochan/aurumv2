import type { Category } from './types';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'salary', name: 'Maaş', kind: 'income', icon: 'Banknote' },
  { id: 'freelance', name: 'Ek Gelir', kind: 'income', icon: 'Laptop' },
  { id: 'bonus', name: 'Prim', kind: 'income', icon: 'Gift' },
  { id: 'refund', name: 'İade', kind: 'income', icon: 'Undo2' },
  { id: 'rent', name: 'Kira', kind: 'expense', icon: 'Home' },
  { id: 'grocery', name: 'Market', kind: 'expense', icon: 'ShoppingCart' },
  { id: 'bills', name: 'Fatura', kind: 'expense', icon: 'Zap' },
  { id: 'transport', name: 'Ulaşım', kind: 'expense', icon: 'Bus' },
  { id: 'fuel', name: 'Akaryakıt', kind: 'expense', icon: 'Fuel' },
  { id: 'dining', name: 'Yemek', kind: 'expense', icon: 'Utensils' },
  { id: 'entertainment', name: 'Eğlence', kind: 'expense', icon: 'Clapperboard' },
  { id: 'health', name: 'Sağlık', kind: 'expense', icon: 'HeartPulse' },
  { id: 'shopping', name: 'Alışveriş', kind: 'expense', icon: 'ShoppingBag' },
  { id: 'subscription', name: 'Abonelik', kind: 'expense', icon: 'Repeat' },
  { id: 'installment', name: 'Taksit', kind: 'expense', icon: 'CreditCard' },
  { id: 'education', name: 'Eğitim', kind: 'expense', icon: 'GraduationCap' },
  { id: 'other', name: 'Diğer', kind: 'expense', icon: 'Circle' },
];

export const DEFAULT_SUBCATEGORIES: Record<string, readonly string[]> = {
  bills: ['Elektrik', 'Su', 'Doğalgaz', 'İnternet', 'Telefon', 'Aidat'],
  grocery: ['Ekmek', 'İçecek / Kola', 'Kahve & Çay', 'Meyve & Sebze', 'Et & Süt', 'Temizlik', 'Atıştırmalık'],
  subscription: ['Netflix', 'Spotify', 'YouTube', 'iCloud / Apple', 'Yapay Zeka'],
  transport: ['Toplu Taşıma', 'Taksi', 'Otopark', 'HGS / Köprü'],
  dining: ['Kahve', 'Öğle Yemeği', 'Akşam Yemeği', 'Fast Food', 'Tatlı'],
  health: ['Eczane', 'Doktor', 'Diş', 'Spor'],
  shopping: ['Giyim', 'Elektronik', 'Ev Eşyası', 'Kişisel Bakım'],
};

/** Varsayılan + kullanıcının eklediği özel alt kategorileri tekrarsız döndürür. */
export function getSubcategoriesForCategory(
  categoryId: string,
  customMap?: Record<string, string[]>,
): string[] {
  const defaults = DEFAULT_SUBCATEGORIES[categoryId] ?? [];
  const custom = customMap?.[categoryId] ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const label of [...defaults, ...custom]) {
    const clean = label.trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}
