import { isAuthWeakPasswordError, type AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

// パスワードの最小文字数（Supabase の Minimum password length と揃える）
export const MIN_PASSWORD_LENGTH = 6;

// weak_password エラーを、満たしていない条件ごとの日本語メッセージにする
export function toWeakPasswordMessage(error: AuthError): string {
  const reasons = isAuthWeakPasswordError(error) ? error.reasons : [];
  const messages: string[] = [];

  if (reasons.includes("length")) {
    messages.push(
      `パスワードは${MIN_PASSWORD_LENGTH}文字以上で入力してください。`
    );
  }
  if (reasons.includes("characters")) {
    messages.push(
      "使用する文字の種類が足りません。英大文字・英小文字・数字・記号を組み合わせてください。"
    );
  }
  if (reasons.includes("pwned")) {
    messages.push(
      "漏えいが確認されている危険なパスワードです。別のパスワードを入力してください。"
    );
  }

  if (messages.length === 0) {
    return "パスワードが弱すぎます。より複雑なパスワードを入力してください。";
  }

  return messages.join("");
}

// 確認メールのリンクから戻ってくるページのURL
export function getEmailRedirectTo(): string {
  return `${window.location.origin}/auth/confirm`;
}

// 登録確認メールを再送し、画面に出すメッセージを返す
export async function resendSignupEmail(
  email: string
): Promise<{ ok: boolean; message: string }> {
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: getEmailRedirectTo() },
  });

  if (!error) {
    return { ok: true, message: "確認メールを再送しました。" };
  }

  console.error(error);

  if (error.status === 429) {
    return {
      ok: false,
      message: "短時間に送信しすぎています。しばらく待ってから再度お試しください。",
    };
  }

  return { ok: false, message: "確認メールの再送に失敗しました。" };
}
