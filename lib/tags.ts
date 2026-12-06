import { supabase } from "@/lib/supabase";
import type { Tag } from "@/lib/types";

// post_tags から結合取得した tags は、単体・配列・null のいずれでも返り得る
type JoinedTags = Tag | Tag[] | null;

type PostTagRow = {
  post_id: number;
  tags: JoinedTags;
};

// タグ一覧を取得
export function fetchTags() {
  return supabase.from("tags").select("id, name").order("id");
}

// 結合取得した tags を配列にそろえる
function normalizeTags(tags: JoinedTags): Tag[] {
  if (!tags) return [];

  return Array.isArray(tags) ? tags : [tags];
}

// 投稿ごとのタグをまとめて取得する（失敗時は null）
export async function fetchTagsByPost(
  postIds: number[]
): Promise<Record<number, Tag[]> | null> {
  if (postIds.length === 0) return {};

  const { data, error } = await supabase
    .from("post_tags")
    .select("post_id, tags(id, name)")
    .in("post_id", postIds);

  if (error) {
    console.error(error);
    return null;
  }

  const grouped: Record<number, Tag[]> = {};

  ((data ?? []) as unknown as PostTagRow[]).forEach((item) => {
    const itemTags = normalizeTags(item.tags);
    if (itemTags.length === 0) return;

    (grouped[item.post_id] ??= []).push(...itemTags);
  });

  return grouped;
}
