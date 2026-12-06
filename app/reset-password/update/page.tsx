"use client";

import { useState } from "react";
import Link from "next/link";
import { isAuthSessionMissingError, type AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { MIN_PASSWORD_LENGTH, toWeakPasswordMessage } from "@/lib/auth";
import FormMessage from "@/components/FormMessage";

const INVALID_LINK_MESSAGE =
  "再設定リンクが無効か、有効期限が切れています。もう一度、再設定メールを送信してください。";

// updateUser のエラーを日本語のメッセージにする
function toUpdatePasswordErrorMessage(error: AuthError): string {
  // セッションがない場合のエラーには code が付かない
  if (isAuthSessionMissingError(error)) return INVALID_LINK_MESSAGE;

  switch (error.code) {
    case "same_password":
      return "前と同じパスワードは使用できません。別のパスワードを入力してください。";
    case "weak_password":
      return toWeakPasswordMessage(error);
    case "session_expired":
    case "session_not_found":
    case "bad_jwt":
    case "user_not_found":
    case "reauthentication_needed":
      return INVALID_LINK_MESSAGE;
    case "over_request_rate_limit":
      return "短時間に操作しすぎています。しばらく待ってから再度お試しください。";
    default:
      return "パスワードの変更に失敗しました。時間をおいて再度お試しください。";
  }
}

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  const showError = (text: string) => {
    setIsError(true);
    setMessage(text);
  };

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;

    if (!password || !confirmPassword) {
      showError("パスワードを入力してください。");
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      showError(
        `パスワードは${MIN_PASSWORD_LENGTH}文字以上で入力してください。`
      );
      return;
    }

    if (password !== confirmPassword) {
      showError("パスワードが一致しません。");
      return;
    }

    setLoading(true);
    setMessage("");

    const { error } = await supabase.auth.updateUser({
      password,
    });

    setLoading(false);

    if (error) {
      showError(toUpdatePasswordErrorMessage(error));
      console.error(error);
      return;
    }

    setIsError(false);
    setMessage("パスワードを変更しました。ログインできます。");
    setPassword("");
    setConfirmPassword("");
  };

  return (
    <div className="login-card">
      <h1 className="login-card__title">新しいパスワードの設定</h1>

      <p className="login-card__text">
        {MIN_PASSWORD_LENGTH}文字以上で、前と異なるパスワードを入力してください。
      </p>

      <form onSubmit={handleUpdatePassword}>
        <div className="login-card__field">
          <label htmlFor="password">新しいパスワード</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </div>

        <div className="login-card__field">
          <label htmlFor="confirmPassword">新しいパスワード（確認）</label>
          <input
            id="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
        </div>

        <FormMessage message={message} isError={isError} />

        <div className="login-card__footer">
          <button
            type="submit"
            className="login-card__submit"
            disabled={loading}
          >
            {loading ? "変更中..." : "パスワードを変更"}
          </button>
        </div>
      </form>

      <div className="login-card__links">
        <Link href="/login" className="login-card__link">
          ログイン画面へ戻る
        </Link>
      </div>
    </div>
  );
}
