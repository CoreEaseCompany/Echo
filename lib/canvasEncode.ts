// 画像を Canvas に描き直して再エンコードする（EXIF などのメタデータは引き継がれない）

type EncodeOptions = {
  // 出力サイズ（元画像のサイズから決める）
  size: (bitmap: ImageBitmap) => { width: number; height: number };
  // Canvas への描画
  draw: (
    context: CanvasRenderingContext2D,
    bitmap: ImageBitmap,
    width: number,
    height: number
  ) => void;
  mime: string;
  // undefined は可逆形式のため指定なし
  quality?: number;
};

export async function encodeViaCanvas(
  file: File,
  { size, draw, mime, quality }: EncodeOptions
): Promise<Blob> {
  // EXIF の向きを反映した状態でピクセルを取得する（Orientation タグが消えても向きが崩れない）
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });

  try {
    const { width, height } = size(bitmap);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context is not available");
    }

    draw(context, bitmap, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, quality)
    );

    // 指定形式で出力できないブラウザ（WebP 非対応など）は別形式で返すため、エラーにする
    if (!blob || blob.type !== mime) {
      throw new Error(`Failed to encode image as ${mime}`);
    }

    return blob;
  } finally {
    bitmap.close();
  }
}
