import type { Metadata } from "next";

// 公開しているサイトの URL（metadata・robots.txt・サイトマップで共有する）
export const SITE_URL = "https://echo.coreease.jp";
export const SITE_NAME = "Echo";

type IndexedPage = {
  title: string;
  description: string;
  // 先頭が "/" のパス
  path: string;
};

// 検索結果に載せるページの metadata。
// 既定は app/layout.tsx の noindex なので、これを使ったページだけが載る。使うページは app/sitemap.ts にも足す。
// 投稿やプロフィールなど、利用者の書いた内容が出るページには使わない。
export function createIndexedMetadata({
  title,
  description,
  path,
}: IndexedPage): Metadata {
  return {
    title,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "ja_JP",
      type: "website",
    },
  };
}
