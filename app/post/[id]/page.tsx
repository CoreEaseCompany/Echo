"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import ChatComposer from "@/components/chat/ChatComposer";
import ChatHeader from "@/components/chat/ChatHeader";
import ChatMessage from "@/components/chat/ChatMessage";
import { useChatComposer } from "@/hooks/chat/useChatComposer";
import { useChatMessages } from "@/hooks/chat/useChatMessages";
import { usePostReactions } from "@/hooks/chat/usePostReactions";
import { getAvatarUrl } from "@/lib/avatar";
import { supabase } from "@/lib/supabase";
import { fetchTagsByPost } from "@/lib/tags";
import type { Comment, PostWithEmpathies, Tag } from "@/lib/types";

export default function PostDetail() {
  const params = useParams();
  const id = Number(params.id as string);

  const [post, setPost] = useState<PostWithEmpathies | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const messagesRef = useRef<HTMLDivElement>(null);
  // 最下部付近を表示しているときだけ、新着で自動スクロールする
  const stickToBottomRef = useRef(true);

  const messages = useChatMessages(post?.id, setErrorMessage);
  const reactions = usePostReactions({ userId, post, setPost, setErrorMessage });
  const composer = useChatComposer({
    userId,
    postId: post?.id,
    setErrorMessage,
    onBeforeSend: () => {
      stickToBottomRef.current = true;
    },
    onSent: messages.addComment,
  });

  const { setInitialComments } = messages;
  const { setIsSaved } = reactions;

  const scrollToBottomIfSticky = useCallback(() => {
    const element = messagesRef.current;

    if (element && stickToBottomRef.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, []);

  // 初期データの取得
  useEffect(() => {
    const getData = async () => {
      // ログインユーザーを取得
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      setUserId(user.id);

      // 投稿を取得
      const { data: postData, error: postError } = await supabase
        .from("posts")
        .select(`
          *,
          empathies (
            id,
            user_id
          )
        `)
        .eq("id", id)
        .single();

      if (postError) {
        console.error(postError);
        setLoading(false);
        return;
      }

      setPost(postData);

      // 保存状態を取得（失敗しても未保存として表示を続ける）
      const { data: savedData, error: savedError } = await supabase
        .from("saved_chats")
        .select("post_id")
        .eq("user_id", user.id)
        .eq("post_id", id)
        .maybeSingle();

      if (savedError) {
        console.error(savedError);
      } else {
        setIsSaved(savedData !== null);
      }

      // タグを取得
      const tagsByPost = await fetchTagsByPost([id]);

      if (tagsByPost) {
        setTags(tagsByPost[id] ?? []);
      }

      // 既存のコメントをメッセージ履歴として取得
      const { data: commentData, error: commentError } = await supabase
        .from("comments")
        .select("*")
        .eq("post_id", id)
        .order("created_at", { ascending: true });

      if (commentError) {
        console.error(commentError);
      } else {
        setInitialComments((commentData ?? []) as Comment[]);
      }

      setLoading(false);
    };

    getData();
  }, [id, setInitialComments, setIsSaved]);

  // 新着時の自動スクロール
  useEffect(() => {
    scrollToBottomIfSticky();
  }, [messages.comments, loading, scrollToBottomIfSticky]);

  // スクロール位置が最下部付近かを記録する
  const handleScroll = () => {
    const element = messagesRef.current;
    if (!element) return;

    stickToBottomRef.current =
      element.scrollHeight - element.scrollTop - element.clientHeight < 40;
  };

  if (loading) {
    return (
      <section className="chat-room chat-room--state">
        <p className="chat-room__state">読み込み中...</p>
      </section>
    );
  }

  if (!userId) {
    return (
      <section className="chat-room chat-room--state">
        <p className="chat-room__state">チャットに参加するにはログインが必要です。</p>
        <Link href="/login" className="chat-room__link">
          ログイン画面へ
        </Link>
      </section>
    );
  }

  if (!post) {
    return (
      <section className="chat-room chat-room--state">
        <p className="chat-room__state">投稿が見つかりません。</p>
        <Link href="/" className="chat-room__link">
          ← 投稿一覧へ戻る
        </Link>
      </section>
    );
  }

  return (
    <section className="chat-room">
      <ChatHeader
        title={post.content}
        tags={tags}
        empathyCount={post.empathies.length}
        hasEmpathy={reactions.hasEmpathy}
        isSaved={reactions.isSaved}
        savingChat={reactions.savingChat}
        onToggleSaved={reactions.toggleSaved}
        onToggleEmpathy={reactions.toggleEmpathy}
      />

      {/* メッセージ一覧（この領域だけスクロール） */}
      <div
        className="chat-room__messages"
        ref={messagesRef}
        onScroll={handleScroll}
      >
        {messages.comments.length === 0 && (
          <p className="chat-room__empty">まだメッセージはありません。</p>
        )}

        {messages.comments.map((comment) => (
          <ChatMessage
            key={comment.id}
            comment={comment}
            isMine={comment.user_id === userId}
            avatarUrl={getAvatarUrl(messages.avatarPaths[comment.user_id])}
            mediaUrl={
              comment.media_path
                ? messages.mediaUrls[comment.media_path]
                : undefined
            }
            onMediaLoad={scrollToBottomIfSticky}
            onMediaError={messages.handleMediaError}
            onDelete={messages.deleteComment}
          />
        ))}
      </div>

      {errorMessage && (
        <p className="chat-room__error" role="alert">
          {errorMessage}
        </p>
      )}

      <ChatComposer composer={composer} />
    </section>
  );
}
