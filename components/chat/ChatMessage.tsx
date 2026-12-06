import ChatMedia from "@/components/ChatMedia";
import UserAvatar from "@/components/UserAvatar";
import type { Comment } from "@/lib/types";

type ChatMessageProps = {
  comment: Comment;
  isMine: boolean;
  avatarUrl: string | null;
  // 添付メディアの署名付きURL（未発行なら undefined）
  mediaUrl: string | undefined;
  onMediaLoad: () => void;
  onMediaError: (path: string) => void;
  onDelete: (comment: Comment) => void;
};

// チャットのメッセージ1件
export default function ChatMessage({
  comment,
  isMine,
  avatarUrl,
  mediaUrl,
  onMediaLoad,
  onMediaError,
  onDelete,
}: ChatMessageProps) {
  const mediaPath = comment.media_path;

  return (
    <div className={`chat-message${isMine ? " chat-message--mine" : ""}`}>
      <UserAvatar
        userId={comment.user_id}
        avatarUrl={avatarUrl}
        className="chat-message__avatar"
        href={`/profile/${comment.user_id}`}
        ariaLabel="プロフィールを見る"
      />

      <div className="chat-message__body">
        {comment.content && (
          <p className="chat-message__text">{comment.content}</p>
        )}

        {mediaPath && comment.media_type && (
          <ChatMedia
            type={comment.media_type}
            url={mediaUrl}
            onLoad={onMediaLoad}
            onError={() => onMediaError(mediaPath)}
          />
        )}

        <div className="chat-message__meta">
          <small>
            {new Date(comment.created_at).toLocaleTimeString("ja-JP", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>

          {isMine && (
            <button
              type="button"
              className="chat-message__delete"
              onClick={() => onDelete(comment)}
            >
              削除
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
