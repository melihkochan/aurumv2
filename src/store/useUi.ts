import { create } from 'zustand';
import type { DocumentCategory } from '@/domain/types';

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

interface UiState {
  sheet: SheetName;
  addMode: AddMode;
  editingAccountId: string | null;
  selectedDebtId: string | null;
  selectedTxId: string | null;
  uploadContext: UploadContext | null;
  previewDocumentId: string | null;
  openAdd: (mode?: AddMode) => void;
  openGoal: () => void;
  openAccount: (editId?: string) => void;
  openDebt: () => void;
  openDebtPayment: (debtId: string) => void;
  openTxDetail: (txId: string) => void;
  openDocumentUpload: (ctx?: UploadContext) => void;
  openDocumentPreview: (docId: string) => void;
  closeDocumentPreview: () => void;
  openReportExport: () => void;
  close: () => void;
}

export const useUi = create<UiState>((set) => ({
  sheet: null,
  addMode: 'expense',
  editingAccountId: null,
  selectedDebtId: null,
  selectedTxId: null,
  uploadContext: null,
  previewDocumentId: null,
  openAdd: (mode = 'expense') => set({ sheet: 'add', addMode: mode }),
  openGoal: () => set({ sheet: 'goal' }),
  openAccount: (editId) => set({ sheet: 'account', editingAccountId: editId ?? null }),
  openDebt: () => set({ sheet: 'debt' }),
  openDebtPayment: (debtId) => set({ sheet: 'debt-payment', selectedDebtId: debtId }),
  openTxDetail: (txId) => set({ sheet: 'tx-detail', selectedTxId: txId }),
  openDocumentUpload: (ctx) => set({ sheet: 'doc-upload', uploadContext: ctx ?? null }),
  openDocumentPreview: (docId) => set({ previewDocumentId: docId }),
  closeDocumentPreview: () => set({ previewDocumentId: null }),
  openReportExport: () => set({ sheet: 'report-export' }),
  close: () => set({ sheet: null, uploadContext: null, editingAccountId: null }),
}));
