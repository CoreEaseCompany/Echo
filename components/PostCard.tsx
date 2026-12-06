"use client";

import Link from "next/link";
import { useState } from "react";
import { updatePostContent } from "@/lib/posts";
import type { Post, Tag } from "@/lib/types";

type Props = {
  post: Pick<Post, "id" | "user_id" | "content">;
  // ログインユーザー（編集・削除の判定用。未ログインは null）
  viewerId: string | null;
  username: string;
  tags: Tag[];
  // 省略すると編集・削除ボタンを表示しない
  onDelete?: (postId: number) => void;
};

export default function PostCard({
  post,
  viewerId,
  username,
  tags,
  onDelete,
}: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [displayContent, setDisplayContent] = useState(post.content);
  const [isSaving, setIsSaving] = useState(false);

  // 編集開始
  const handleEdit = () => {
    setEditContent(displayContent);
    setIsEditing(true);
  };

  // 編集キャンセル
  const handleCancel = () => {
    setEditContent(displayContent);
    setIsEditing(false);
  };

  // 投稿更新
  const handleUpdate = async () => {
    const trimmedContent = editContent.trim();

    if (!trimmedContent) {
      alert("投稿内容を入力してください");
      return;
    }

    if (isSaving) return;

    setIsSaving(true);

    const { error } = await updatePostContent(post.id, trimmedContent);

    setIsSaving(false);

    if (error) {
      alert(error.message);
      return;
    }

    setDisplayContent(trimmedContent);
    setIsEditing(false);
  };

  const canManage =
    onDelete !== undefined && viewerId !== null && post.user_id === viewerId;

  return (
    <article className="post-card">
      <div className="post-card__content">

        {/* ヘッダー：投稿者 */}
        <div className="post-card__header">
          <Link
            href={`/profile/${post.user_id}`}
            className="post-card__username"
          >
            {username}
          </Link>
        </div>

        {/* ボディ：投稿内容・タグ */}
        <div className="post-card__body">

          {isEditing ? (
            <textarea
              className="post-card__edit"
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={4}
              disabled={isSaving}
            />
          ) : (
            <div className="post-card__post-body">
              <Link
                href={`/post/${post.id}`}
                className="post-card__post-link"
              >
                <p className="post-card__text">
                  {displayContent}
                </p>
              </Link>
            </div>
          )}

          {/* タグ */}
          {tags.length > 0 && (
            <div className="post-card__tags">
              {tags.map((tag) => (
                <span key={tag.id} className="post-card__tag">
                  #{tag.name}
                </span>
              ))}
            </div>
          )}

        </div>

        {/* フッター：操作ボタン */}
        {canManage && (
          <div className="post-card__actions">
            {isEditing ? (
              <>
                <button
                  onClick={handleUpdate}
                  disabled={isSaving}
                >
                  {isSaving ? "保存中..." : "保存"}
                </button>

                <button
                  onClick={handleCancel}
                  disabled={isSaving}
                >
                  キャンセル
                </button>
              </>
            ) : (
              <>
                <button onClick={handleEdit}>
                  編集
                </button>

                <button onClick={() => onDelete?.(post.id)}>
                  削除
                </button>
              </>
            )}
          </div>
        )}

      </div>
    </article>
  );
}
