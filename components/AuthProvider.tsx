"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { supabase } from "@/lib/supabase";
import LoginRequiredModal from "@/components/LoginRequiredModal";

// loading: 確認中 / user: ログイン済み / guest: 「ログインせずに進む」を選択済み / anonymous: どちらでもない
export type AuthStatus = "loading" | "user" | "guest" | "anonymous";

type AuthContextValue = {
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  // ゲストとして閲覧を始める
  enterGuest: () => void;
  // 「ログインしてください。」モーダルを開く（操作時用）
  requireLogin: () => void;
};

// ゲスト状態はタブを閉じるまで保持する
const GUEST_STORAGE_KEY = "echo:guest";

function readGuestFlag(): boolean {
  try {
    return sessionStorage.getItem(GUEST_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeGuestFlag(value: boolean) {
  try {
    if (value) {
      sessionStorage.setItem(GUEST_STORAGE_KEY, "1");
    } else {
      sessionStorage.removeItem(GUEST_STORAGE_KEY);
    }
  } catch {
    // 保存できない環境ではこのページ表示中のみゲスト扱い
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth は AuthProvider の内側で使ってください");
  }
  return value;
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  // undefined: 確認中
  const [session, setSession] = useState<
    { userId: string; email: string | null } | null | undefined
  >(undefined);
  const [isGuest, setIsGuest] = useState(false);
  // 操作時に開くモーダル（開いた画面のパス。画面が変わったら自動で閉じる）
  const [modalPath, setModalPath] = useState<string | null>(null);
  const pathname = usePathname();

  // ログイン状態の取得・監視
  useEffect(() => {
    const apply = (
      next: { user: { id: string; email?: string } } | null
    ) => {
      if (next) {
        // ログインしたらゲスト状態は不要
        writeGuestFlag(false);
        setIsGuest(false);
        setSession({ userId: next.user.id, email: next.user.email ?? null });
      } else {
        setIsGuest(readGuestFlag());
        setSession(null);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      apply(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      apply(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const enterGuest = useCallback(() => {
    writeGuestFlag(true);
    setIsGuest(true);
  }, []);

  const requireLogin = useCallback(() => {
    setModalPath(pathname);
  }, [pathname]);

  const closeModal = useCallback(() => setModalPath(null), []);

  const status: AuthStatus =
    session === undefined
      ? "loading"
      : session
        ? "user"
        : isGuest
          ? "guest"
          : "anonymous";

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      userId: session?.userId ?? null,
      email: session?.email ?? null,
      enterGuest,
      requireLogin,
    }),
    [status, session, enterGuest, requireLogin]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}

      {modalPath !== null && modalPath === pathname && (
        <LoginRequiredModal closeLabel="閉じる" onClose={closeModal} />
      )}
    </AuthContext.Provider>
  );
}
