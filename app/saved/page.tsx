"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PostCard from "@/components/PostCard";
import { fetchUsernames, getDisplayName } from "@/lib/profiles";
import { supabase } from "@/lib/supabase";
import { fetchTagsByPost } from "@/lib/tags";
import type { Post, Tag } from "@/lib/types";

// saved_chats から結合取得した posts は、単体・配列・null のいずれでも返り得る
type SavedChatRow = {
  created_at: string;
  posts: Post | Post[] | null;
};

export default function SavedChats() {
  const [posts, setPosts] = useState<Post[]>([]);
  // user_id → ユーザー名
  const [usernames, setUsernames] = useState<Record<string, string | null>>({});
  const [postTags, setPostTags] = useState<Record<number, Tag[]>>({});
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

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

      // 保存したチャットを投稿と結合して取得（保存した新しい順）
      const { data, error } = await supabase
        .from("saved_chats")
        .select("created_at, posts(id, user_id, content, created_at)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.error(error);
        setErrorMessage("保存したチャットを取得できませんでした。");
        setLoading(false);
        return;
      }

      const savedPosts = ((data ?? []) as unknown as SavedChatRow[]).flatMap(
        (row) => {
          if (!row.posts) return [];
          return Array.isArray(row.posts) ? row.posts : [row.posts];
        }
      );

      setPosts(savedPosts);

      if (savedPosts.length === 0) {
        setLoading(false);
        return;
      }

      // 投稿者のプロフィールを取得（失敗しても「名前未設定」で表示する）
      const loadedUsernames = await fetchUsernames(
        savedPosts.map((post) => post.user_id)
      );

      if (loadedUsernames) {
        setUsernames(loadedUsernames);
      }

      // 投稿に紐づくタグを取得（失敗してもタグなしで表示する）
      const loadedTags = await fetchTagsByPost(savedPosts.map((post) => post.id));

      if (loadedTags) {
        setPostTags(loadedTags);
      }

      setLoading(false);
    };

    getData();
  }, []);

  if (loading) {
    return (
      <section className="saved-chats">
        <h1 className="saved-chats__title">保存したチャット</h1>
        <p className="saved-chats__state">読み込み中...</p>
      </section>
    );
  }

  if (!userId) {
    return (
      <section className="saved-chats">
        <h1 className="saved-chats__title">保存したチャット</h1>
        <p className="saved-chats__state">
          保存したチャットを見るにはログインが必要です。
        </p>
        <Link href="/login" className="saved-chats__link">
          ログイン画面へ
        </Link>
      </section>
    );
  }

  return (
    <section className="saved-chats">
      <h1 className="saved-chats__title">保存したチャット</h1>

      {errorMessage ? (
        <p className="saved-chats__state" role="alert">
          {errorMessage}
        </p>
      ) : posts.length === 0 ? (
        <p className="saved-chats__state">保存したチャットはありません。</p>
      ) : (
        <div className="saved-chats__list">
          {/* 保存一覧では編集・削除を行わないため onDelete は渡さない */}
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              viewerId={userId}
              username={getDisplayName(usernames[post.user_id])}
              tags={postTags[post.id] ?? []}
            />
          ))}
        </div>
      )}
    </section>
  );
}
