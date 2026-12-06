// 画像を Canvas で再エンコードし、EXIF などのメタデータ（位置情報・撮影日時・カメラ情報）を取り除く

import { encodeViaCanvas } from "@/lib/canvasEncode";

// 入力 MIME → 出力品質（undefined は可逆形式のため指定なし）
const OUTPUT_QUALITY: Record<string, number | undefined> = {
  "image/jpeg": 0.9,
  "image/png": undefined,
  "image/webp": 0.9,
};

export async function stripImageMetadata(file: File): Promise<Blob> {
  if (!(file.type in OUTPUT_QUALITY)) {
    throw new Error(`Unsupported image type: ${file.type}`);
  }

  return encodeViaCanvas(file, {
    // 元のサイズのまま
    size: (bitmap) => ({ width: bitmap.width, height: bitmap.height }),
    // 透過を維持するため背景は塗らない
    draw: (context, bitmap) => context.drawImage(bitmap, 0, 0),
    mime: file.type,
    quality: OUTPUT_QUALITY[file.type],
  });
}
