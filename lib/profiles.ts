// プロフィール（profiles テーブル）の取得と表示名

import { supabase } from "@/lib/supabase";

// ユーザー名が未設定のときの表示名
export const UNNAMED = "名前未設定";

export function getDisplayName(username: string | null | undefined): string {
  return username || UNNAMED;
}

// user_id → ユーザー名 をまとめて取得する（失敗時は null）
export async function fetchUsernames(
  userIds: string[]
): Promise<Record<string, string | null> | null> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, username")
    .in("user_id", ids);

  if (error) {
    console.error(error);
    return null;
  }

  const usernames: Record<string, string | null> = {};

  for (const profile of data ?? []) {
    usernames[profile.user_id] = profile.username;
  }

  return usernames;
}

// user_id → アイコン画像のパス をまとめて取得する（失敗時は null）
// プロフィールがないユーザーは NULL（色アイコン）として含める
export async function fetchAvatarPaths(
  userIds: string[]
): Promise<Record<string, string | null> | null> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, avatar_path")
    .in("user_id", ids);

  if (error) {
    console.error(error);
    return null;
  }

  const paths: Record<string, string | null> = {};

  for (const userId of ids) {
    paths[userId] = null;
  }

  for (const profile of data ?? []) {
    paths[profile.user_id] = profile.avatar_path;
  }

  return paths;
}
