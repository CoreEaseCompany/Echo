"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthProvider";

// ログイン済み・ゲストで共通のナビゲーション
// （ゲストがログイン必須の画面を開くと、遷移先でログインを促すモーダルが出る）
function MainNavLinks() {
  return (
    <>
      <Link href="/" className="header-nav-link">
        ホーム
      </Link>

      <Link href="/post" className="header-nav-link">
        投稿する
      </Link>

      <Link href="/profile" className="header-nav-link">
        プロフィール
      </Link>

      <Link href="/saved" className="header-nav-link">
        保存したチャット
      </Link>
    </>
  );
}

export default function Header() {
  const { status, email } = useAuth();
  const router = useRouter();

  // ログアウト処理
  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("ログアウトに失敗しました");
      return;
    }

    router.push("/login");
    router.refresh();
  };

  return (
    <header className="site-header">

      {/* Echoタイトル */}
      <Link href="/" className="header-brand">
        <Image
          src="/images/Logo.png"
          alt="Echo"
          width={80}
          height={80}
          loading="eager"
          className="header-logo"
        />
      </Link>

      {/* ナビゲーション */}
      {status !== "loading" && (
        <nav className="header-nav">
          {status === "user" ? (
            <>
              <MainNavLinks />

              <button
                onClick={handleLogout}
                className="header-nav-link"
              >
                ログアウト
              </button>

              <span className="header-email">
                {email}
              </span>
            </>
          ) : (
            <>
              {status === "guest" && <MainNavLinks />}

              <Link href="/login" className="header-nav-link">
                ログイン
              </Link>

              <Link href="/register" className="header-nav-link">
                新規登録
              </Link>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
