// Supabase Storage へのアップロード・削除の共通処理

import { supabase } from "@/lib/supabase";

// ファイルをアップロードする（同名のファイルは上書きしない。失敗時は throw）
export async function uploadToBucket(
  bucket: string,
  path: string,
  blob: Blob,
  contentType: string
): Promise<void> {
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType,
    upsert: false,
  });

  if (error) {
    throw error;
  }
}

// ファイルを削除する（失敗はログのみ）
export async function removeFromBucket(
  bucket: string,
  path: string
): Promise<void> {
  const { error } = await supabase.storage.from(bucket).remove([path]);

  if (error) {
    console.error(error);
  }
}
