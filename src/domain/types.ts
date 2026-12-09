export type ISODate = string; // YYYY-MM-DD

export type Currency = 'TRY' | 'USD' | 'EUR';

export type AssetKey = 'gramGold' | 'quarterGold' | 'halfGold' | 'fullGold' | 'usd' | 'eur';

export type AccountKind = 'bank' | 'cash' | 'card';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  currency: Currency;
  /** Açılış bakiyesi (kuruş / cent) */
  openingBalanceMinor: number;
  /** Kredi kartı için isteğe bağlı toplam limit (kuruş) */
  creditLimitMinor?: number;
  /** Kredi kartı aylık son ödeme günü (1-31) */
  paymentDueDay?: number;
  /** Kart / hesap görsel vurgu rengi (ör. #1E7A56) */
  cardColor?: string;
  /** Banka veya kurum adı (ör. Garanti BBVA, Yapı Kredi, Papara) */
  bankName?: string;
  /** Kart veya hesap sahibi adı */
  holderName?: string;
  /** Kart son 4 hanesi */
  last4?: string;
  /** Son kullanma tarihi (AA/YY) */
  expiry?: string;
  /** Hesap IBAN bilgisi */
  iban?: string;
  /** Arşivlenen hesaplar ana listede gizlenir ama net varlık ve geçmiş korunur. */
  archived?: boolean;
  createdAt: string;
}

export interface ReminderPrefs {
  upcomingDays: number;
  salaryAlerts: boolean;
  billAlerts: boolean;
  debtAlerts: boolean;
  cardAlerts: boolean;
  goalAlerts?: boolean;
}

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  /** lucide ikon adı */
  icon: string;
  monthlyBudgetMinor?: number;
}

export type TxKind = 'income' | 'expense' | 'transfer';
export type TxStatus = 'done' | 'planned';

export interface TransactionDeduction {
  id: string;
  label: string;
  amountMinor: number;
}

export interface TransactionLineItem {
  id: string;
  label: string;
  amountMinor: number;
}

export interface Transaction {
  id: string;
  kind: TxKind;
  /** Her zaman pozitif (kuruş / cent) — hesaba yatan / çıkan fiili tutar */
  amountMinor: number;
  grossMinor?: number;
  deductions?: TransactionDeduction[];
  accountId: string;
  /** Sadece transfer */
  toAccountId?: string;
  categoryId?: string;
  /** Fatura (İnternet, Su, Telefon) veya Market (Ekmek, Kola...) alt kalemi */
  subcategory?: string;
  /** Tek işlem içindeki ayrı ürün/kalem kırılımları */
  lineItems?: TransactionLineItem[];
  note?: string;
  occurredOn: ISODate;
  status: TxStatus;
  recurringId?: string;
  createdAt: string;
}

export type LotSide = 'buy' | 'sell';

export interface AssetLot {
  id: string;
  assetKey: AssetKey;
  side: LotSide;
  quantity: number;
  /** Birim fiyat, TRY kuruş */
  unitPriceMinor: number;
  occurredOn: ISODate;
  note?: string;
  /** Verilirse alış hesaptan düşer, satış hesaba eklenir */
  fundingAccountId?: string;
  createdAt: string;
}

export type Frequency = 'monthly' | 'weekly' | 'yearly';

export interface Recurring {
  id: string;
  kind: 'income' | 'expense';
  name: string;
  amountMinor: number;
  accountId: string;
  categoryId?: string;
  frequency: Frequency;
  /** Aylık için ayın günü (1-31) */
  dayOfMonth: number;
  startOn: ISODate;
  endOn?: ISODate;
  /** Taksit sayısı (toplam) */
  installmentsTotal?: number;
  lastGeneratedOn?: ISODate;
  active: boolean;
  createdAt: string;
}

export interface Goal {
  id: string;
  title: string;
  icon: string;
  targetMinor: number;
  savedMinor: number;
  targetOn?: ISODate;
  createdAt: string;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  /** Pozitif: ekleme, negatif: çekme (kuruş) */
  deltaMinor: number;
  occurredOn: ISODate;
  note?: string;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DebtUnit = 'TRY' | AssetKey;
export type DebtDirection = 'owe' | 'owed';

export type DebtPaymentSource = 'none' | 'account' | 'portfolio';

export interface DebtPayment {
  id: string;
  /** Altın/Döviz ise adet/gram; TRY ise 1 */
  quantity: number;
  /** Altın/Döviz ise birim fiyat (kuruş); TRY ise ödenen tutar (kuruş) */
  unitPriceMinor: number;
  /** Toplam TL karşılığı (kuruş) */
  totalPaidMinor: number;
  occurredOn: ISODate;
  fundingAccountId?: string;
  /** Altın/Döviz borcunda portföyden mi yoksa hesaptan mı düşüldüğü */
  paymentSource?: DebtPaymentSource;
  /** Portföyden düşüldüğünde oluşturulan ilişkili AssetLot kimliği */
  linkedLotId?: string;
  note?: string;
  createdAt: string;
}

export interface DebtRecord {
  id: string;
  direction: DebtDirection;
  personName: string;
  unit: DebtUnit;
  /** Altın/Döviz ise adet/gram (ör. 7); TRY ise kuruş (ör. 1_500_000) */
  totalAmount: number;
  dueOn?: ISODate;
  note?: string;
  payments: DebtPayment[];
  createdAt: string;
}

export type DocumentCategory =
  | 'salary_slip'
  | 'bank_statement'
  | 'receipt'
  | 'invoice'
  | 'rent_agreement'
  | 'contract'
  | 'tax'
  | 'insurance'
  | 'other';

export type DocumentSyncStatus = 'local' | 'uploading' | 'synced' | 'error';

export interface VaultDocument {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: DocumentCategory;
  /** İsteğe bağlı ilişkili işlem */
  transactionId?: string;
  /** Cihaz içi dosya yolu veya web IndexedDB anahtarı (`idb://...`) — asla base64 değildir */
  localUri?: string;
  /** Supabase özel bucket yolu (`{userId}/{docId}/{fileName}`) */
  storagePath?: string;
  checksumSha256?: string;
  syncStatus: DocumentSyncStatus;
  uploadError?: string;
  uploadedAt: string;
  updatedAt: string;
}

export type WatchMediaType = 'movie' | 'series';
export type WatchStatus = 'planned' | 'watching' | 'watched';

export interface WatchlistItem {
  id: string;
  title: string;
  mediaType: WatchMediaType;
  status: WatchStatus;
  rating?: number;
  year?: string;
  posterUrl?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

/** Birim başına TRY kuruş */
export type PriceMap = Partial<Record<AssetKey, number>>;
