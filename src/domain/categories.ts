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
