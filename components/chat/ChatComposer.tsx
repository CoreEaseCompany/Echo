"use client";

import { useRef } from "react";
import type { ChangeEvent, KeyboardEvent } from "react";
import ChatMedia from "@/components/ChatMedia";
import type { useChatComposer } from "@/hooks/chat/useChatComposer";
import { CHAT_MEDIA_ACCEPT } from "@/lib/chatMedia";
import { COMMENT_MAX_LENGTH } from "@/lib/constants";

type ChatComposerProps = {
  composer: ReturnType<typeof useChatComposer>;
};

// チャットの入力欄（下部固定）
export default function ChatComposer({ composer }: ChatComposerProps) {
  const {
    input,
    setInput,
    sending,
    processing,
    preparedMedia,
    previewUrl,
    canSend,
    isGuest,
    requireLogin,
    attachFile,
    clearAttachment,
    send,
  } = composer;

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 添付ファイルの選択
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 同じファイルを選び直せるようにする
    e.target.value = "";

    if (!file) return;

    attachFile(file);
  };

  // Enter で送信、Shift+Enter で改行
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <form
      className="chat-room__form"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {processing && <p className="chat-room__processing">画像を処理中...</p>}

      {/* 送信前のプレビュー */}
      {preparedMedia && previewUrl && (
        <div className="chat-room__preview">
          <ChatMedia type={preparedMedia.type} url={previewUrl} />

          <button
            type="button"
            className="chat-room__preview-remove"
            onClick={clearAttachment}
            disabled={sending}
          >
            取り消す
          </button>
        </div>
      )}

      <textarea
        className="chat-room__input"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        maxLength={COMMENT_MAX_LENGTH}
        rows={2}
        placeholder="メッセージを入力（Enterで送信 / Shift+Enterで改行）"
        disabled={sending}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept={CHAT_MEDIA_ACCEPT}
        onChange={handleFileChange}
        hidden
      />

      <div className="chat-room__form-footer">
        <div className="chat-room__form-actions">
          <button
            type="button"
            className="chat-room__attach"
            onClick={() => {
              // ゲストはファイル選択を開かずログインを促す
              if (isGuest) {
                requireLogin();
                return;
              }
              fileInputRef.current?.click();
            }}
            disabled={sending || processing}
          >
            画像・動画
          </button>

          <span className="chat-room__count">
            {input.length}/{COMMENT_MAX_LENGTH}
          </span>
        </div>

        {/* ゲストは押せるようにして、押したらログインを促す */}
        <button
          type="submit"
          className="button"
          disabled={!isGuest && !canSend}
        >
          {sending ? "送信中..." : "送信"}
        </button>
      </div>
    </form>
  );
}
