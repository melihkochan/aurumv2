import { create } from 'zustand';
import type { AssetKey, DocumentCategory, LotSide } from '@/domain/types';

export type AddMode = 'expense' | 'income' | 'transfer' | 'asset';
export type KasaTab = 'accounts' | 'assets' | 'debts';
export type SheetName =
  | null
  | 'add'
  | 'goal'
  | 'account'
  | 'debt'
  | 'debt-payment'
  | 'tx-detail'
  | 'doc-upload'
  | 'report-export';

export interface UploadContext {
  transactionId?: string;
  defaultCategory?: DocumentCategory;
  defaultTitle?: string;
}

export interface ToastState {
  message: string;
  tone: 'success' | 'info' | 'error';
}

interface UiState {
  sheet: SheetName;
  addMode: AddMode;
  addAssetKey: AssetKey | null;
  addAssetSide: LotSide | null;
  kasaTabIntent: KasaTab | null;
  editingTxId: string | null;
  editingLotId: string | null;
  editingAccountId: string | null;
  editingDebtId: string | null;
  editingDebtPaymentId: string | null;
  editingGoalId: string | null;
  selectedDebtId: string | null;
  selectedTxId: string | null;
  uploadContext: UploadContext | null;
  previewDocumentId: string | null;
  toast: ToastState | null;
  setKasaTabIntent: (tab: KasaTab | null) => void;
  openAdd: (mode?: AddMode, opts?: { assetKey?: AssetKey; side?: LotSide }) => void;
  openEditTx: (txId: string) => void;
  openEditLot: (lotId: string) => void;
  openGoal: (editGoalId?: string) => void;
  openAccount: (editId?: string) => void;
  openDebt: (editDebtId?: string) => void;
  openDebtPayment: (debtId: string, editPaymentId?: string) => void;
  openTxDetail: (txId: string) => void;
  openDocumentUpload: (ctx?: UploadContext) => void;
  openDocumentPreview: (docId: string) => void;
  closeDocumentPreview: () => void;
  openReportExport: () => void;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  clearToast: () => void;
  close: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useUi = create<UiState>((set) => ({
  sheet: null,
  addMode: 'expense',
  addAssetKey: null,
  addAssetSide: null,
  kasaTabIntent: null,
  editingTxId: null,
  editingLotId: null,
  editingAccountId: null,
  editingDebtId: null,
  editingDebtPaymentId: null,
  editingGoalId: null,
  selectedDebtId: null,
  selectedTxId: null,
  uploadContext: null,
  previewDocumentId: null,
  toast: null,
  setKasaTabIntent: (kasaTabIntent) => set({ kasaTabIntent }),
  openAdd: (mode = 'expense', opts) =>
    set({
      sheet: 'add',
      addMode: mode,
      addAssetKey: opts?.assetKey ?? null,
      addAssetSide: opts?.side ?? null,
      editingTxId: null,
      editingLotId: null,
    }),
  openEditTx: (txId) =>
    set({
      sheet: 'add',
      editingTxId: txId,
      editingLotId: null,
      addAssetKey: null,
      addAssetSide: null,
    }),
  openEditLot: (lotId) =>
    set({
      sheet: 'add',
      addMode: 'asset',
      editingLotId: lotId,
      editingTxId: null,
      addAssetKey: null,
      addAssetSide: null,
    }),
  openGoal: (editGoalId) => set({ sheet: 'goal', editingGoalId: editGoalId ?? null }),
  openAccount: (editId) => set({ sheet: 'account', editingAccountId: editId ?? null }),
  openDebt: (editDebtId) => set({ sheet: 'debt', editingDebtId: editDebtId ?? null }),
  openDebtPayment: (debtId, editPaymentId) =>
    set({
      sheet: 'debt-payment',
      selectedDebtId: debtId,
      editingDebtPaymentId: editPaymentId ?? null,
    }),
  openTxDetail: (txId) => set({ sheet: 'tx-detail', selectedTxId: txId }),
  openDocumentUpload: (ctx) => set({ sheet: 'doc-upload', uploadContext: ctx ?? null }),
  openDocumentPreview: (docId) => set({ previewDocumentId: docId }),
  closeDocumentPreview: () => set({ previewDocumentId: null }),
  openReportExport: () => set({ sheet: 'report-export' }),
  showToast: (message, tone = 'success') => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: { message, tone } });
    toastTimer = setTimeout(() => {
      toastTimer = null;
      set({ toast: null });
    }, 2600);
  },
  clearToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = null;
    set({ toast: null });
  },
  close: () =>
    set({
      sheet: null,
      addAssetKey: null,
      addAssetSide: null,
      editingTxId: null,
      editingLotId: null,
      editingAccountId: null,
      editingDebtId: null,
      editingDebtPaymentId: null,
      editingGoalId: null,
      uploadContext: null,
    }),
}));
