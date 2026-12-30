import type { Metadata } from "next";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import AuthProvider from "@/components/AuthProvider";
import Header from "@/components/Header";
import WebAnalytics from "@/components/WebAnalytics";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

// 検索結果に載せないことを既定とし、載せるページだけ createIndexedMetadata（lib/site.ts）で許可する。
// canonical と openGraph は全ページに継承されるため、ここには書かない。
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: "気持ちを共有する匿名SNS",
  robots: { index: false, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          <Header />

          <main className="app-main flex-1 w-full min-h-0">
            <AuthGuard>{children}</AuthGuard>
          </main>
        </AuthProvider>

        <footer className="site-footer border-t border-gray-200 py-2 text-center text-xs">
          <span className="site-footer-label">© 2026 Echo</span>
          {/* 登録画面などの入力内容を失わないよう、規約類は新しいタブで開く */}
          <Link
            href="/terms"
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="site-footer-link"
          >
            利用規約
          </Link>
          <Link
            href="/privacy"
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="site-footer-link"
          >
            プライバシーポリシー
          </Link>
        </footer>

        <WebAnalytics />
      </body>
    </html>
  );
}
