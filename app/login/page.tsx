"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { resendSignupEmail } from "@/lib/auth";
import FormMessage from "@/components/FormMessage";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // メール未確認でログインできなかったときのアドレス（再送ボタン表示用）
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const router = useRouter();

  // ログイン処理
  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setMessage("");
    setUnconfirmedEmail(null);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setIsError(true);
      if (error.code === "email_not_confirmed") {
        setMessage(
          "メールアドレスの確認が完了していません。届いた確認メールのリンクを開いてください。"
        );
        setUnconfirmedEmail(email);
      } else {
        setMessage("メールアドレスまたはパスワードが正しくありません");
      }
      setSubmitting(false);
      return;
    }

    // ログイン成功後はホーム画面へ遷移
    router.push("/");
  };

  // 確認メールの再送
  const handleResend = async () => {
    if (!unconfirmedEmail || resending) return;

    setResending(true);
    const result = await resendSignupEmail(unconfirmedEmail);
    setResending(false);

    setIsError(!result.ok);
    setMessage(result.message);
  };

  return (
    <div className="login-card">
      <h1 className="login-card__title">ログイン</h1>

      <form onSubmit={handleLogin}>
        <div className="login-card__field">
          <label htmlFor="login-email">メールアドレス</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="login-card__field">
          <label htmlFor="login-password">パスワード</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <FormMessage message={message} isError={isError} />

        {unconfirmedEmail && (
          <div className="login-card__links login-card__links--inline">
            <button
              type="button"
              className="login-card__link"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? "再送中..." : "確認メールを再送する"}
            </button>
          </div>
        )}

        <div className="login-card__footer">
          <button
            type="submit"
            className="login-card__submit"
            disabled={submitting}
          >
            {submitting ? "ログイン中..." : "ログイン"}
          </button>
        </div>
      </form>

      <div className="login-card__links">
        <Link href="/reset-password" className="login-card__link">
          パスワードを忘れた方はこちら
        </Link>
        <Link href="/register" className="login-card__link">
          新規登録はこちら
        </Link>
      </div>
    </div>
  );
}
