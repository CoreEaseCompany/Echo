"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import LoginRequiredModal from "@/components/LoginRequiredModal";

// ログインしていなくても開けるページ（前方一致）
const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/reset-password",
  "/auth/confirm",
  "/terms",
  "/privacy",
  "/about",
];

// ゲスト（ログインせずに進む）で閲覧できるページ：ホーム・チャット・他人のプロフィール
const GUEST_PATH_PATTERNS = [/^\/$/, /^\/post\/[^/]+$/, /^\/profile\/[^/]+$/];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

function isGuestPath(pathname: string): boolean {
  return GUEST_PATH_PATTERNS.some((pattern) => pattern.test(pathname));
}

// 未ログインで公開ページ以外を開いたら、ログイン画面へ移動させる。
// ゲストはホーム・チャット・他人のプロフィールのみ閲覧でき、それ以外はモーダルで案内する。
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status } = useAuth();
  const isPublic = isPublicPath(pathname);

  // 未ログインならログイン画面へ（戻るボタンで戻れないよう replace）
  useEffect(() => {
    if (!isPublic && status === "anonymous") {
      router.replace("/login");
    }
  }, [isPublic, status, router]);

  if (isPublic) return children;

  if (status === "user") return children;

  if (status === "guest") {
    if (isGuestPath(pathname)) return children;

    // ログインが必要な画面は中身を出さずにモーダルで案内する
    return (
      <LoginRequiredModal
        closeLabel="ホームへ戻る"
        onClose={() => router.push("/")}
      />
    );
  }

  // 確認中・移動中は中身を表示しない
  return null;
}
