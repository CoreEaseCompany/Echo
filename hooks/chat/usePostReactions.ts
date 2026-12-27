// チャット画面の投稿に対する操作：共感・保存

import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { PG_UNIQUE_VIOLATION } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import type { PostWithEmpathies } from "@/lib/types";

type Options = {
  userId: string;
  post: PostWithEmpathies | null;
  setPost: Dispatch<SetStateAction<PostWithEmpathies | null>>;
  setErrorMessage: (message: string) => void;
  // 未ログインで共感・保存しようとしたときに呼ぶ（ログインを促す）
  onRequireLogin: () => void;
};

export function usePostReactions({
  userId,
  post,
  setPost,
  setErrorMessage,
  onRequireLogin,
}: Options) {
  // このチャットを保存済みか（初期値は画面側の初期取得でセットする）
  const [isSaved, setIsSaved] = useState(false);
  // 保存・保存解除の処理中（二重クリック防止）
  const [savingChat, setSavingChat] = useState(false);

  // 共感済みかどうか
  const hasEmpathy =
    post?.empathies.some((empathy) => empathy.user_id === userId) ?? false;

  // 共感ボタン
  const toggleEmpathy = async () => {
    if (!userId) {
      onRequireLogin();
      return;
    }

    if (!post) return;

    setErrorMessage("");

    if (hasEmpathy) {
      const { error } = await supabase
        .from("empathies")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", userId);

      if (error) {
        console.error(error);
        setErrorMessage("共感を取り消せませんでした。");
        return;
      }

      setPost({
        ...post,
        empathies: post.empathies.filter(
          (empathy) => empathy.user_id !== userId
        ),
      });
    } else {
      const { data, error } = await supabase
        .from("empathies")
        .insert({
          post_id: post.id,
          user_id: userId,
        })
        .select()
        .single();

      if (error) {
        console.error(error);
        setErrorMessage("共感できませんでした。");
        return;
      }

      setPost({
        ...post,
        empathies: [...post.empathies, data],
      });
    }
  };

  // チャットの保存・保存解除
  const toggleSaved = async () => {
    if (!userId) {
      onRequireLogin();
      return;
    }

    if (!post) return;

    if (savingChat) return;

    setSavingChat(true);
    setErrorMessage("");

    try {
      if (isSaved) {
        const { error } = await supabase
          .from("saved_chats")
          .delete()
          .eq("user_id", userId)
          .eq("post_id", post.id);

        if (error) {
          console.error(error);
          setErrorMessage("保存を解除できませんでした。");
          return;
        }

        setIsSaved(false);
      } else {
        const { error } = await supabase
          .from("saved_chats")
          .insert({ user_id: userId, post_id: post.id });

        // 一意制約違反は別タブなどで保存済みのため成功とみなす
        if (error && error.code !== PG_UNIQUE_VIOLATION) {
          console.error(error);
          setErrorMessage("保存できませんでした。");
          return;
        }

        setIsSaved(true);
      }
    } finally {
      setSavingChat(false);
    }
  };

  return {
    hasEmpathy,
    toggleEmpathy,
    isSaved,
    setIsSaved,
    savingChat,
    toggleSaved,
  };
}
