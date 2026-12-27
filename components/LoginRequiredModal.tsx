"use client";

import Link from "next/link";
import { useEffect } from "react";

type Props = {
  // 閉じるボタンの文言（画面遷移時は「ホームへ戻る」など）
  closeLabel: string;
  onClose: () => void;
};

// ログインが必要な画面・操作で表示するモーダル
export default function LoginRequiredModal({ closeLabel, onClose }: Props) {
  // Esc で閉じる
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="login-modal" onClick={onClose}>
      <div
        className="login-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="login-modal-title" className="login-modal__title">
          ログインしてください。
        </p>

        <p className="login-modal__text">
          この操作にはログインが必要です。
        </p>

        <div className="login-modal__actions">
          <Link href="/login" className="login-card__submit">
            ログイン画面へ
          </Link>

          <button
            type="button"
            className="login-card__link"
            onClick={onClose}
            autoFocus
          >
            {closeLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
