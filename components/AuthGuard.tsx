"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// ログインしていなくても開けるページ（前方一致）
const PUBLIC_PATHS = ["/login", "/register", "/reset-password", "/auth/confirm"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

// 未ログインで公開ページ以外を開いたら、ログイン画面へ移動させる
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // null: 確認中
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const isPublic = isPublicPath(pathname);

  // ログイン状態の取得・監視
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setLoggedIn(session !== null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoggedIn(session !== null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // 未ログインならログイン画面へ（戻るボタンで戻れないよう replace）
  useEffect(() => {
    if (!isPublic && loggedIn === false) {
      router.replace("/login");
    }
  }, [isPublic, loggedIn, router]);

  if (isPublic) return children;

  // 確認中・移動中は中身を表示しない
  if (!loggedIn) return null;

  return children;
}
