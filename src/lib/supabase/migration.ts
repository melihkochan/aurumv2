import type { SupabaseClient } from '@supabase/supabase-js';
import {
  summarizeLocalData,
  validateLocalDataForMigration,
  type MigrationSummary,
} from '@/domain/migrationValidation';
import type { AurumData } from '@/store/createAurumStore';
import { pushLocalSnapshotToCloud } from './sync';

export { summarizeLocalData, validateLocalDataForMigration, type MigrationSummary };

export interface MigrationResult {
  uploadedRecords: number;
  uploadedFiles: number;
  warnings: string[];
}

/**
 * Yerel veriyi Supabase PostgreSQL + özel bucket'a idempotent olarak aktarır.
 * Hata durumunda yerel veri kesinlikle silinmez.
 */
export async function migrateLocalDataToCloud(
  data: AurumData,
  userId: string,
  supabase: SupabaseClient,
): Promise<MigrationResult> {
  const res = await pushLocalSnapshotToCloud(data, userId, supabase, { pruneDeleted: false });
  return {
    uploadedRecords: res.uploadedRecords,
    uploadedFiles: res.uploadedFiles,
    warnings: res.warnings,
  };
}
