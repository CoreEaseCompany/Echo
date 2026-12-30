import type { MetadataRoute } from "next";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import { SITE_URL } from "@/lib/site";

// 検索結果に載せるページ（createIndexedMetadata を使うページ）だけを並べる
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    // 更新日を管理していないため、lastModified は付けない
    { url: `${SITE_URL}/about` },
    { url: `${SITE_URL}/terms`, lastModified: TERMS_VERSION },
    { url: `${SITE_URL}/privacy`, lastModified: PRIVACY_VERSION },
  ];
}
