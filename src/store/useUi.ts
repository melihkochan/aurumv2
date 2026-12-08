import { create } from 'zustand';
import type { AssetKey, DocumentCategory, LotSide } from '@/domain/types';

export type AddMode = 'expense' | 'income' | 'transfer' | 'asset';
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
  editingAccountId: string | null;
  selectedDebtId: string | null;
  selectedTxId: string | null;
  uploadContext: UploadContext | null;
  previewDocumentId: string | null;
  toast: ToastState | null;
  openAdd: (mode?: AddMode, opts?: { assetKey?: AssetKey; side?: LotSide }) => void;
  openGoal: () => void;
  openAccount: (editId?: string) => void;
  openDebt: () => void;
  openDebtPayment: (debtId: string) => void;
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
  editingAccountId: null,
  selectedDebtId: null,
  selectedTxId: null,
  uploadContext: null,
  previewDocumentId: null,
  toast: null,
  openAdd: (mode = 'expense', opts) =>
    set({
      sheet: 'add',
      addMode: mode,
      addAssetKey: opts?.assetKey ?? null,
      addAssetSide: opts?.side ?? null,
    }),
  openGoal: () => set({ sheet: 'goal' }),
  openAccount: (editId) => set({ sheet: 'account', editingAccountId: editId ?? null }),
  openDebt: () => set({ sheet: 'debt' }),
  openDebtPayment: (debtId) => set({ sheet: 'debt-payment', selectedDebtId: debtId }),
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
      uploadContext: null,
      editingAccountId: null,
    }),
}));
