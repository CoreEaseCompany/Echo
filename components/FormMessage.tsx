type FormMessageProps = {
  message: string;
  // false のときはお知らせ（info）の見た目にする
  isError: boolean;
};

// 認証系フォームのエラー・お知らせメッセージ（空文字なら何も表示しない）
export default function FormMessage({ message, isError }: FormMessageProps) {
  if (!message) return null;

  return (
    <p
      className={`login-card__message${
        isError ? "" : " login-card__message--info"
      }`}
    >
      {message}
    </p>
  );
}
