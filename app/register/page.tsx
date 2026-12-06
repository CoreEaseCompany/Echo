"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  getEmailRedirectTo,
  resendSignupEmail,
  toWeakPasswordMessage,
} from "@/lib/auth";
import FormMessage from "@/components/FormMessage";

// signUp のエラーを日本語のメッセージにする
function toRegisterErrorMessage(error: AuthError): string {
  switch (error.code) {
    case "weak_password":
      return toWeakPasswordMessage(error);
    case "validation_failed":
    case "email_address_invalid":
      return "メールアドレスの形式が正しくありません。";
    case "user_already_exists":
    case "email_exists":
      return "このメールアドレスは既に登録されています。";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "短時間に送信しすぎています。しばらく待ってから再度お試しください。";
    default:
      return "登録に失敗しました。時間をおいて再度お試しください。";
  }
}

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const router = useRouter();

  // ユーザー登録処理
  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setMessage("");

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: getEmailRedirectTo() },
    });

    setSubmitting(false);

    if (error) {
      console.error(error);
      setIsError(true);
      setMessage(toRegisterErrorMessage(error));
      return;
    }

    // メール確認が不要な設定の場合は、そのままログイン状態になる
    if (data.session) {
      router.push("/");
      return;
    }

    // メール確認が有効な場合、登録済みのアドレスでもエラーにならず identities が空で返る
    if (data.user?.identities?.length === 0) {
      setIsError(true);
      setMessage("このメールアドレスは既に登録されています。");
      return;
    }

    setSentTo(email);
  };

  // 確認メールの再送
  const handleResend = async () => {
    if (!sentTo || resending) return;

    setResending(true);
    const result = await resendSignupEmail(sentTo);
    setResending(false);

    setIsError(!result.ok);
    setMessage(result.message);
  };

  // 確認メール送信後の案内
  if (sentTo) {
    return (
      <div className="login-card">
        <h1 className="login-card__title">確認メールを送信しました</h1>

        <p className="login-card__text">
          {sentTo} に確認メールを送信しました。
          メール内のリンクを開いて登録を完了してください。
        </p>

        <FormMessage message={message} isError={isError} />

        <div className="login-card__footer">
          <button
            type="button"
            className="login-card__submit"
            onClick={handleResend}
            disabled={resending}
          >
            {resending ? "再送中..." : "確認メールを再送する"}
          </button>
        </div>

        <div className="login-card__links">
          <Link href="/login" className="login-card__link">
            ログイン画面へ
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="login-card">
      <h1 className="login-card__title">ユーザー登録</h1>

      <form onSubmit={handleRegister}>
        <div className="login-card__field">
          <label htmlFor="register-email">メールアドレス</label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="login-card__field">
          <label htmlFor="register-password">パスワード</label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <FormMessage message={message} isError={isError} />

        <div className="login-card__footer">
          <button
            type="submit"
            className="login-card__submit"
            disabled={submitting}
          >
            {submitting ? "登録中..." : "登録"}
          </button>
        </div>
      </form>

      <div className="login-card__links">
        <Link href="/login" className="login-card__link">
          ログイン画面に戻る
        </Link>
      </div>
    </div>
  );
}
