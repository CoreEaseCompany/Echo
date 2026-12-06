// プロフィールアイコン画像（Storage 公開バケット avatars）の加工・アップロード・URL・削除

import { encodeViaCanvas } from "@/lib/canvasEncode";
import { removeFromBucket, uploadToBucket } from "@/lib/storage";
import { supabase } from "@/lib/supabase";

export const AVATAR_BUCKET = "avatars";

// 保存する画像の一辺（px）
const AVATAR_SIZE = 256;
const OUTPUT_MIME = "image/jpeg";
const OUTPUT_QUALITY = 0.9;
// 透過画像を JPEG にしたとき黒くならないよう塗る背景色
const BACKGROUND_COLOR = "#ffffff";

const INPUT_MAX_BYTES = 10 * 1024 * 1024;
const INPUT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

// file input の accept 属性用
export const AVATAR_ACCEPT = INPUT_MIME_TYPES.join(",");

// 中央を正方形に切り抜いて 256px の JPEG にする
// Canvas で描き直すため、EXIF（位置情報・撮影日時など）は引き継がれない
export async function prepareAvatarImage(
  file: File
): Promise<{ blob: Blob } | { error: string }> {
  if (!INPUT_MIME_TYPES.includes(file.type)) {
    return { error: "JPEG・PNG・WebP の画像を選択してください。" };
  }

  if (file.size > INPUT_MAX_BYTES) {
    return { error: "画像は10MBまで選択できます。" };
  }

  try {
    return { blob: await cropAndEncode(file) };
  } catch (error) {
    // 元画像はアップロードしない
    console.error(error);
    return { error: "画像を処理できませんでした。別の画像をお試しください。" };
  }
}

function cropAndEncode(file: File): Promise<Blob> {
  return encodeViaCanvas(file, {
    size: () => ({ width: AVATAR_SIZE, height: AVATAR_SIZE }),
    draw: (context, bitmap) => {
      context.fillStyle = BACKGROUND_COLOR;
      context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);

      // 短辺を一辺とする中央の正方形を切り抜く
      const side = Math.min(bitmap.width, bitmap.height);
      const sx = (bitmap.width - side) / 2;
      const sy = (bitmap.height - side) / 2;
      context.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    },
    mime: OUTPUT_MIME,
    quality: OUTPUT_QUALITY,
  });
}

// Storage にアップロードし、保存したパスを返す（失敗時は throw）
export async function uploadAvatar(userId: string, blob: Blob): Promise<string> {
  // DB の profiles_avatar_path_owner_check と同じ形式にする
  // 公開URLのキャッシュで古い画像が残らないよう、毎回新しいファイル名にする
  const path = `${userId}/${crypto.randomUUID()}.jpg`;

  await uploadToBucket(AVATAR_BUCKET, path, blob, OUTPUT_MIME);

  return path;
}

// パスから公開URLを組み立てる（通信なし）
export function getAvatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;

  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Storage からファイルを削除する（失敗はログのみ）
export function removeAvatar(path: string): Promise<void> {
  return removeFromBucket(AVATAR_BUCKET, path);
}
