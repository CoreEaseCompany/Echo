// 投稿（posts テーブル）の更新・削除

import { removeAllChatMedia } from "@/lib/chatMedia";
import { supabase } from "@/lib/supabase";

// 1回に取得するコメント数（PostgREST の上限に合わせる）
const COMMENT_PAGE_SIZE = 1000;

// 投稿のチャットに添付されたファイルのパスをすべて取得する（失敗時は null）
async function fetchMediaPaths(postId: number): Promise<string[] | null> {
  const paths: string[] = [];
  let lastId = 0;

  // 取得中にコメントが消えても読み飛ばさないよう、件数ではなく id で続きを取得する
  while (true) {
    const { data, error } = await supabase
      .from("comments")
      .select("id, media_path")
      .eq("post_id", postId)
      .not("media_path", "is", null)
      .gt("id", lastId)
      .order("id")
      .limit(COMMENT_PAGE_SIZE);

    if (error) {
      console.error(error);
      return null;
    }

    if (data.length === 0) return paths;

    paths.push(...data.map((comment) => comment.media_path));
    lastId = data[data.length - 1].id;
  }
}

// 投稿を、チャットに添付されたファイルごと削除する（失敗時は alert して false）
export async function deletePost(postId: number): Promise<boolean> {
  // 投稿を先に消すとコメントも消え、ほかのユーザーのファイルを削除する権限がなくなる
  const mediaPaths = await fetchMediaPaths(postId);

  if (!mediaPaths || !(await removeAllChatMedia(mediaPaths))) {
    alert("削除に失敗しました");
    return false;
  }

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
