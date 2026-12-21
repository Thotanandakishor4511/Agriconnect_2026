/** Storage methods exposed as `AgriApi['storage']`. */
export interface StorageContract {
  upload(bucket: 'avatars' | 'visit-photos' | 'product-images', uri: string, userId: string): Promise<string>;
}
