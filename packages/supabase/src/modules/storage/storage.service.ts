import type { AgriSupabaseClient } from '../../supabase-client';
import type { StorageContract } from './storage.contract';
import { createStorageRepository } from './storage.repository';

/** Public storage contract (`AgriApi['storage']`). */
export type StorageService = StorageContract;

/**
 * Business operations for file uploads (avatar, visit photos, product images).
 * Downloads the remote URI, derives a file path and uploads it to Supabase Storage.
 */
export function createStorageService(sb: AgriSupabaseClient): StorageService {
  const repo = createStorageRepository(sb);

  return {
    /** Downloads a local/remote URI as a blob, uploads it to the bucket and returns its public URL. */
    async uploadFileToStorage(bucket, uri, userId) {
      const res = await fetch(uri);
      const blob = await res.blob();
      const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      await repo.uploadStorageObject(bucket, path, blob);
      return repo.getStoragePublicUrl(bucket, path);
    },
  };
}
