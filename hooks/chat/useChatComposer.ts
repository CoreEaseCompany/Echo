// チャットの入力欄：本文・添付メディア・送信

import { useState } from "react";
import { useObjectUrlPreview } from "@/hooks/useObjectUrlPreview";
import {
  prepareChatMedia,
  removeChatMedia,
  uploadChatMedia,
} from "@/lib/chatMedia";
import type { PreparedMedia } from "@/lib/chatMedia";
import { supabase } from "@/lib/supabase";
import type { Comment } from "@/lib/types";

const mediaBlob = (media: PreparedMedia) => media.blob;

type Options = {
  userId: string;
  postId: number | undefined;
  setErrorMessage: (message: string) => void;
  // 未ログインで送信・添付しようとしたときに呼ぶ（ログインを促す）
  onRequireLogin: () => void;
  // 送信を始める直前に呼ぶ（自動スクロールを有効にするため）
  onBeforeSend: () => void;
  // 送信したメッセージを一覧に追加する
  onSent: (added: Comment) => void;
};

export function useChatComposer({
  userId,
  postId,
  setErrorMessage,
  onRequireLogin,
  onBeforeSend,
  onSent,
}: Options) {
  // 未ログイン（ゲスト）は閲覧のみ
  const isGuest = !userId;

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // 添付画像の再エンコード中
  const [processing, setProcessing] = useState(false);
  // 送信待ちの添付メディア（画像はメタデータ除去済み）とそのプレビューURL
  const {
    value: preparedMedia,
    url: previewUrl,
    replace: replaceAttachment,
  } = useObjectUrlPreview(mediaBlob);

  // 送信できる状態か（本文かメディアのどちらかが必要）
  const canSend =
    !sending && !processing && (input.trim() !== "" || preparedMedia !== null);

  // 添付ファイルを検証・加工してセットする
  const attachFile = async (file: File) => {
    setErrorMessage("");
    setProcessing(true);

    const result = await prepareChatMedia(file);

    setProcessing(false);

    if ("error" in result) {
      setErrorMessage(result.error);
      return;
    }

    replaceAttachment(result.media);
  };

  const clearAttachment = () => replaceAttachment(null);

  // メッセージ送信
  const send = async () => {
    const trimmed = input.trim();

    if (!userId) {
      onRequireLogin();
      return;
    }

    if (!postId) return;

    if (!canSend) return;

    setSending(true);
    setErrorMessage("");
    onBeforeSend();

    try {
      let mediaPath: string | null = null;

      if (preparedMedia) {
        try {
          mediaPath = await uploadChatMedia(userId, postId, preparedMedia);
        } catch (error) {
          console.error(error);
          setErrorMessage("ファイルを送信できませんでした。時間をおいて再度お試しください。");
          return;
        }
      }

      const { data, error } = await supabase
        .from("comments")
        .insert({
          user_id: userId,
          post_id: postId,
          content: trimmed,
          media_path: mediaPath,
          media_type: preparedMedia?.type ?? null,
        })
        .select()
        .single();

      if (error) {
        console.error(error);

        // メッセージが登録できなかったファイルは残さない
        if (mediaPath) {
          await removeChatMedia(mediaPath);
        }

        setErrorMessage("送信できませんでした。時間をおいて再度お試しください。");
        return;
      }

      // 自分の送信分は返り値で追加する
      onSent(data as Comment);

      setInput("");
      replaceAttachment(null);
    } finally {
      setSending(false);
    }
  };

  return {
    input,
    setInput,
    sending,
    processing,
    preparedMedia,
    previewUrl,
    canSend,
    isGuest,
    requireLogin: onRequireLogin,
    attachFile,
    clearAttachment,
    send,
  };
}
