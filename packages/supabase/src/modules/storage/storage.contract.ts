/** Storage methods exposed as `AgriApi['storage']`. */
export interface StorageContract {
  uploadFileToStorage(bucket: 'avatars' | 'visit-photos' | 'product-images', uri: string, userId: string): Promise<string>;
}
