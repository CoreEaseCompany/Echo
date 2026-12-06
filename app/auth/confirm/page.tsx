"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Status = "checking" | "success" | "error";

// 確認メールのリンクから戻ってくるページ。
// URL の #access_token=... は supabase クライアントが自動で読み取り、セッションを作る。
export default function AuthConfirmPage() {
  const [status, setStatus] = useState<Status>("checking");
  const router = useRouter();

  useEffect(() => {
    // supabase クライアントが hash を消す前に、リンク期限切れなどのエラーを読み取っておく
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const hasLinkError = hashParams.has("error") || hashParams.has("error_description");

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      // getSession は、URL からのセッション取得が終わるまで待ってから結果を返す
      const { data, error } = await supabase.auth.getSession();
      if (cancelled) return;

      if (hasLinkError || error || !data.session) {
        if (error) console.error(error);
        setStatus("error");
        return;
      }

      setStatus("success");
      timer = setTimeout(() => router.replace("/"), 2000);
    };

    check();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [router]);

  return (
    <div className="login-card">
      <h1 className="login-card__title">メールアドレスの確認</h1>

      {status === "checking" && <p className="login-card__text">確認中...</p>}

      {status === "success" && (
        <p className="login-card__message login-card__message--info">
          メールアドレスの確認が完了しました。ホーム画面へ移動します。
        </p>
      )}

      {status === "error" && (
        <p className="login-card__message">
          リンクが無効か、期限が切れています。ログイン画面から確認メールを再送してください。
        </p>
      )}

      <div className="login-card__links">
        {status === "success" ? (
          <Link href="/" className="login-card__link">
            ホーム画面へ
          </Link>
        ) : (
          <Link href="/login" className="login-card__link">
            ログイン画面へ
          </Link>
        )}
      </div>
    </div>
  );
}
