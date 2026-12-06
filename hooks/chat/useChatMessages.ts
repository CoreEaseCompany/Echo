// チャットのメッセージ一覧：添付メディアの署名付きURL・アイコン画像・Realtime 購読・削除

import { useCallback, useEffect, useRef, useState } from "react";
import { createChatMediaUrls, removeChatMedia } from "@/lib/chatMedia";
import { fetchAvatarPaths } from "@/lib/profiles";
import { supabase } from "@/lib/supabase";
import type { Comment } from "@/lib/types";

// 同じ id のメッセージが既にあれば追加しない（送信の返り値と Realtime の重複対策）
function appendComment(comments: Comment[], added: Comment): Comment[] {
  return comments.some((comment) => comment.id === added.id)
    ? comments
    : [...comments, added];
}

export function useChatMessages(
  postId: number | undefined,
  setErrorMessage: (message: string) => void
) {
  const [comments, setComments] = useState<Comment[]>([]);
  // media_path → 署名付きURL
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  // user_id → アイコン画像のパス（NULL は色アイコン）
  const [avatarPaths, setAvatarPaths] = useState<Record<string, string | null>>({});

  // 署名付きURLの再発行は1パスにつき1回まで（期限切れ対策・無限ループ防止）
  const retriedPathsRef = useRef(new Set<string>());
  // アイコン画像を取得済み・取得中の user_id（重複取得の防止）
  const requestedAvatarIdsRef = useRef(new Set<string>());

  // 署名付きURLを発行して追加する
  const loadMediaUrls = useCallback(async (paths: string[]) => {
    const urls = await createChatMediaUrls(paths);
    setMediaUrls((current) => ({ ...current, ...urls }));
  }, []);

  // まだ取得していないユーザーのアイコン画像のパスをまとめて取得する
  const loadAvatars = useCallback(async (userIds: string[]) => {
    const requested = requestedAvatarIdsRef.current;
    const ids = [...new Set(userIds)].filter((userId) => !requested.has(userId));

    if (ids.length === 0) return;

    ids.forEach((userId) => requested.add(userId));

    const paths = await fetchAvatarPaths(ids);

    // 取得できなくても色アイコンで表示する
    if (!paths) return;

    setAvatarPaths((current) => ({ ...current, ...paths }));
  }, []);

  // 既存のメッセージ履歴をセットする
  const setInitialComments = useCallback(
    (loaded: Comment[]) => {
      setComments(loaded);

      // アイコン画像は完了を待たずに取得する
      loadAvatars(loaded.map((comment) => comment.user_id));

      // 添付メディアのURLはまとめて発行する（完了を待たずに表示を始める）
      loadMediaUrls(
        loaded.flatMap((comment) =>
          comment.media_path ? [comment.media_path] : []
        )
      );
    },
    [loadAvatars, loadMediaUrls]
  );

  // メッセージを1件追加する（自分の送信分・Realtime の受信分）
  const addComment = useCallback(
    (added: Comment) => {
      setComments((current) => appendComment(current, added));
      loadAvatars([added.user_id]);

      if (added.media_path) {
        loadMediaUrls([added.media_path]);
      }
    },
    [loadAvatars, loadMediaUrls]
  );

  // 他ユーザーの新着メッセージを購読する
  useEffect(() => {
    if (!postId) return;

    const channel = supabase
      .channel(`post-chat-${postId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "comments",
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          addComment(payload.new as Comment);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [postId, addComment]);

  // 署名付きURLの期限切れなどで表示できないとき、1回だけURLを再発行する
  const handleMediaError = (path: string) => {
    if (retriedPathsRef.current.has(path)) return;

    retriedPathsRef.current.add(path);
    loadMediaUrls([path]);
  };

  // メッセージ削除（自分のものだけ）
  const deleteComment = async (target: Comment) => {
    setErrorMessage("");

    const { error } = await supabase
      .from("comments")
      .delete()
      .eq("id", target.id);

    if (error) {
      console.error(error);
      setErrorMessage("削除できませんでした。");
      return;
    }

    // 行を先に消してからファイルを消す（失敗してもログのみ）
    if (target.media_path) {
      removeChatMedia(target.media_path);
    }

    setComments((current) =>
      current.filter((comment) => comment.id !== target.id)
    );
  };

  return {
    comments,
    mediaUrls,
    avatarPaths,
    setInitialComments,
    addComment,
    handleMediaError,
    deleteComment,
  };
}
