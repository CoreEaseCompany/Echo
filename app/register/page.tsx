"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  getEmailRedirectTo,
  resendSignupEmail,
  toWeakPasswordMessage,
} from "@/lib/auth";
import { OVERSEAS_TRANSFER_ANCHOR, createConsentMetadata } from "@/lib/legal";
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

// 入力内容を失わないよう、規約類は新しいタブで開く
function LegalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="login-card__link"
    >
      {children}
    </Link>
  );
}

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedOverseas, setAgreedOverseas] = useState(false);
  // 同意が足りないまま送信しようとしたら、未チェックの項目に案内を出す
  const [showConsentErrors, setShowConsentErrors] = useState(false);
  const termsRef = useRef<HTMLInputElement>(null);
  const overseasRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // ユーザー登録処理
  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setMessage("");

    // 両方の同意がそろうまで、Supabase へは何も送信しない
    if (!agreedTerms || !agreedOverseas) {
      setShowConsentErrors(true);
      (agreedTerms ? overseasRef : termsRef).current?.focus();
      return;
    }

    setSubmitting(true);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: getEmailRedirectTo(),
        data: createConsentMetadata(),
      },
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

  const termsError = showConsentErrors && !agreedTerms;
  const overseasError = showConsentErrors && !agreedOverseas;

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

        <div className="register-consent">
          <p>
            登録できるのは満16歳以上の方です。未成年の方は、保護者など法定代理人の同意を得たうえで登録してください。
          </p>

          <div className="register-consent__item">
            <input
              ref={termsRef}
              id="register-agree-terms"
              type="checkbox"
              aria-required="true"
              aria-invalid={termsError}
              aria-describedby={
                termsError ? "register-agree-terms-error" : undefined
              }
              checked={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.checked)}
            />
            <label htmlFor="register-agree-terms">
              <LegalLink href="/terms">利用規約</LegalLink>
              に同意し、
              <LegalLink href="/privacy">プライバシーポリシー</LegalLink>
              を確認しました。
            </label>
          </div>
          {termsError && (
            <p
              id="register-agree-terms-error"
              role="alert"
              className="register-consent__error"
            >
              登録するには、利用規約への同意とプライバシーポリシーの確認にチェックしてください。
            </p>
          )}

          {/* プライバシーポリシー第4項の要約。変えたら lib/legal.ts の版も更新する */}
          <section
            className="register-consent__notice"
            aria-labelledby="register-overseas-title"
          >
            <h2 id="register-overseas-title">
              外国の事業者への個人データの提供
            </h2>
            <p>
              会員登録、認証、データの保存のために、次の外国の事業者に個人データを提供します。同意いただけない場合、会員登録はできません。
            </p>

            <h3>Supabase（シンガポール）：データの保存、認証</h3>
            <ul>
              <li>
                提供する個人データ：メールアドレスなどのアカウント情報、プロフィール、投稿、チャット、画像、動画、共感や保存の記録、通信の記録
              </li>
              <li>
                国の制度：民間部門を対象とする個人情報保護法（PDPA）があります。APECの越境プライバシールール（CBPR）システムに参加しています。警察官が、刑事手続のために、事業者に情報の提出を命じることができる制度があります。
              </li>
              <li>
                保護の措置：運営者の指示の範囲での取扱い、暗号化とアクセス制限、再委託先の管理、漏えい時の通知、本人からの請求の運営者への転送、契約終了後の削除が、契約で定められています。匿名化した集計データは、同社が自らの目的で利用することがあります。
              </li>
            </ul>

            <h3>Resend（米国）：認証メールの送信</h3>
            <ul>
              <li>
                提供する個人データ：メールアドレス、認証メールの内容と送信状況
              </li>
              <li>
                国の制度：民間部門全体を対象とする包括的な個人情報保護の法律はなく、分野や州ごとの法律があります。APECのCBPRシステムに参加しています。
              </li>
              <li>
                保護の措置：メール送信に必要な範囲での取扱い、暗号化とアクセス制限、再委託先の管理、漏えい時の通知、本人からの請求への協力、契約終了後の返却または削除が、契約で定められています。送信サービスの利用状況に関する情報は、同社が不正対策やサービスの改善のために利用することがあります。
              </li>
            </ul>

            <h3>契約から確認できていない点</h3>
            <p>
              OECDプライバシーガイドラインの8原則のうち、収集制限、データ内容、公開の各原則については、対応する措置のすべてを契約から確認できていません。
            </p>

            <p>
              詳しくは、
              <LegalLink href={`/privacy#${OVERSEAS_TRANSFER_ANCHOR}`}>
                プライバシーポリシー第4項
              </LegalLink>
              をご覧ください。
            </p>
          </section>

          <div className="register-consent__item">
            <input
              ref={overseasRef}
              id="register-agree-overseas"
              type="checkbox"
              aria-required="true"
              aria-invalid={overseasError}
              aria-describedby={
                overseasError ? "register-agree-overseas-error" : undefined
              }
              checked={agreedOverseas}
              onChange={(e) => setAgreedOverseas(e.target.checked)}
            />
            <label htmlFor="register-agree-overseas">
              メールアドレス、アカウント情報、投稿などの個人データが、シンガポールのSupabaseと米国のResendに提供されることに同意します。
            </label>
          </div>
          {overseasError && (
            <p
              id="register-agree-overseas-error"
              role="alert"
              className="register-consent__error"
            >
              登録するには、外国の事業者への個人データの提供への同意にチェックしてください。
            </p>
          )}

          <p>※ リンクは新しいタブで開きます。</p>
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
