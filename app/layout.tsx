import type { Metadata } from "next";
import AuthGuard from "@/components/AuthGuard";
import AuthProvider from "@/components/AuthProvider";
import Header from "@/components/Header";
import WebAnalytics from "@/components/WebAnalytics";
import "./globals.css";

export const metadata: Metadata = {
  title: "Echo",
  description: "気持ちを共有する匿名SNS",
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
        </footer>

        <WebAnalytics />
      </body>
    </html>
  );
}
