// MP4 / MOV 動画から、位置情報・撮影機種などのメタデータを取り除く
//
// MP4 / MOV は「箱（box）」を並べた構造になっている。
//   [大きさ 4バイト][種類 4文字][中身 ...]
// 位置情報は次の箱に入っている。
//   ・iPhone：moov > meta（com.apple.quicktime.location.ISO6709）
//   ・Android や古い iPhone：moov > udta > ©xyz
//
// 箱を削除するとファイル内の位置がずれて再生できなくなるため、
// 大きさは変えずに、種類を "free"（空き領域）に書き換えて中身を 0 で埋める。
// 再エンコードしないので速く、画質も変わらない。

// 中をさらに調べる箱
const CONTAINER_TYPES = new Set(["moov", "trak"]);
// 中身を消す箱
const METADATA_TYPES = new Set(["udta", "meta"]);
// XMP（Adobe のメタデータ形式。位置情報が入ることがある）を表す uuid 箱
const XMP_UUID = "be7acfcb97a942e89c71999491e3afac";

export async function stripVideoMetadata(file: File): Promise<Blob> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  let hasMovieBox = false;

  // start〜end の範囲に並んでいる箱を順に調べる
  const walk = (start: number, end: number, isTopLevel: boolean) => {
    let offset = start;

    while (offset < end) {
      if (end - offset < 8) {
        throw new Error("Invalid box header");
      }

      let size = view.getUint32(offset);
      const type = readText(bytes, offset + 4, 4);
      let headerSize = 8;

      if (size === 1) {
        // 4GB を超えうる箱は、続く 8バイトに本当の大きさが入っている
        if (end - offset < 16) {
          throw new Error("Invalid large box header");
        }
        const largeSize = view.getBigUint64(offset + 8);
        if (largeSize > BigInt(end - offset)) {
          throw new Error("Box exceeds file size");
        }
        size = Number(largeSize);
        headerSize = 16;
      } else if (size === 0) {
        // 0 は「範囲の最後まで」を表す
        size = end - offset;
      }

      if (size < headerSize || offset + size > end) {
        throw new Error(`Invalid box size: ${type}`);
      }

      if (METADATA_TYPES.has(type) || isXmpBox(bytes, type, offset + headerSize, offset + size)) {
        blankBox(bytes, offset, headerSize, size);
      } else if (CONTAINER_TYPES.has(type)) {
        if (type === "moov" && isTopLevel) {
          hasMovieBox = true;
        }
        walk(offset + headerSize, offset + size, false);
      }

      offset += size;
    }
  };

  walk(0, bytes.length, true);

  // moov が無いものは MP4 / MOV として読めていない
  if (!hasMovieBox) {
    throw new Error("Movie box not found");
  }

  return new Blob([buffer], { type: file.type });
}

function readText(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function isXmpBox(
  bytes: Uint8Array,
  type: string,
  contentStart: number,
  boxEnd: number
): boolean {
  if (type !== "uuid" || boxEnd - contentStart < 16) return false;

  const uuid = Array.from(bytes.subarray(contentStart, contentStart + 16))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return uuid === XMP_UUID;
}

// 箱の種類を "free" にして、大きさの部分以外を 0 で埋める
function blankBox(
  bytes: Uint8Array,
  offset: number,
  headerSize: number,
  size: number
) {
  bytes.set([0x66, 0x72, 0x65, 0x65], offset + 4); // "free"
  bytes.fill(0, offset + headerSize, offset + size);
}
