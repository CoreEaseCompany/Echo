"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// メールのリンクから認証情報付きの URL で開かれるため、計測しないページ
const UNTRACKED_PATHS = ["/auth/confirm", "/reset-password/update"];

// 認証情報が解析サービスへ送られないよう、URL からクエリと hash を除く。
// null を返したイベントは送信されない（ページビュー以外のイベントにも適用される）。
function removeSensitiveUrlParts(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const { origin, pathname } = new URL(event.url);
    if (UNTRACKED_PATHS.includes(pathname.replace(/\/+$/, ""))) return null;

    return { ...event, url: `${origin}${pathname}` };
  } catch {
    // 解釈できない URL は、何が含まれるか分からないため送信しない
    return null;
  }
}

// Server Component の layout からは関数を props で渡せないため、Client Component に分けている
export default function WebAnalytics() {
  return <Analytics beforeSend={removeSensitiveUrlParts} />;
}
