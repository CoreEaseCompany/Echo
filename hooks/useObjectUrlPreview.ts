import { useCallback, useEffect, useRef, useState } from "react";

type Preview<T> = {
  value: T | null;
  url: string | null;
};

// 送信・保存前の Blob をプレビュー用の Object URL と一緒に保持する。
// 差し替え時とアンマウント時に古い URL を解放する。
// toBlob は再生成されない関数（モジュールレベルで定義したもの）を渡す。
export function useObjectUrlPreview<T>(toBlob: (value: T) => Blob) {
  const [preview, setPreview] = useState<Preview<T>>({ value: null, url: null });
  const urlRef = useRef<string | null>(null);

  const replace = useCallback(
    (value: T | null) => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
      }

      const url = value ? URL.createObjectURL(toBlob(value)) : null;
      urlRef.current = url;
      setPreview({ value, url });
    },
    [toBlob]
  );

  // アンマウント時にプレビューURLを解放する
  useEffect(() => {
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
      }
    };
  }, []);

  return { value: preview.value, url: preview.url, replace };
}
