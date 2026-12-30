import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// 載せないページもクロールは拒否しない。
// 拒否すると検索エンジンが noindex を読めず、URL だけが検索結果に残ることがあるため。
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
