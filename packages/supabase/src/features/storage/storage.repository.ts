import type { AgriSupabaseClient } from '../../supabase-client';

/** Storage bucket accepted by `api.storage.upload`. */
export type StorageBucket = 'avatars' | 'visit-photos' | 'product-images';

/**
 * Data access for Supabase Storage uploads and public URL generation.
 */
export function createStorageRepository(sb: AgriSupabaseClient) {
  return {
    /** Uploads a blob to a storage bucket; throws the Supabase error message on failure. */
    async uploadFile(bucket: StorageBucket, path: string, blob: Blob): Promise<void> {
      const { error } = await sb.storage
        .from(bucket)
        .upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (error) throw new Error(error.message);
    },

    /** Returns the public URL for an uploaded storage object. */
    getPublicUrl(bucket: StorageBucket, path: string): string {
      const { data } = sb.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    },
  };
}

export type StorageRepository = ReturnType<typeof createStorageRepository>;
