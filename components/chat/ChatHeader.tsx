import type { Tag } from "@/lib/types";

type ChatHeaderProps = {
  title: string;
  tags: Tag[];
  empathyCount: number;
  hasEmpathy: boolean;
  isSaved: boolean;
  savingChat: boolean;
  onToggleSaved: () => void;
  onToggleEmpathy: () => void;
};

// チャット画面のヘッダー：タイトル・タグ・共感・保存
export default function ChatHeader({
  title,
  tags,
  empathyCount,
  hasEmpathy,
  isSaved,
  savingChat,
  onToggleSaved,
  onToggleEmpathy,
}: ChatHeaderProps) {
  return (
    <header className="chat-room__header">
      <h1 className="chat-room__title">{title}</h1>

      {tags.length > 0 && (
        <ul className="chat-room__tags">
          {tags.map((tag) => (
            <li key={tag.id} className="chat-room__tag">
              #{tag.name}
            </li>
          ))}
        </ul>
      )}

      <div className="chat-room__empathy">
        <span>共感数：{empathyCount}</span>

        <div className="chat-room__header-actions">
          <button
            type="button"
            className="button"
            onClick={onToggleSaved}
            disabled={savingChat}
          >
            {isSaved ? "保存を解除" : "保存する"}
          </button>

          <button
            type="button"
            className="button"
            onClick={onToggleEmpathy}
          >
            {hasEmpathy ? "共感を取り消す" : "共感する"}
          </button>
        </div>
      </div>
    </header>
  );
}
