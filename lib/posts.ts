// 投稿（posts テーブル）の更新・削除

import { supabase } from "@/lib/supabase";

// 投稿を削除する（失敗時は alert して false）
export async function deletePost(postId: number): Promise<boolean> {
  const { error } = await supabase.from("posts").delete().eq("id", postId);

  if (error) {
    alert("削除に失敗しました");
    return false;
  }

  return true;
}

// 投稿の本文を更新する
export function updatePostContent(postId: number, content: string) {
  return supabase.from("posts").update({ content }).eq("id", postId);
}
