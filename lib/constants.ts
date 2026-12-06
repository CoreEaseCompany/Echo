// アプリ全体で共有する定数

// 投稿本文の最大文字数（DB の CHECK 制約と揃える）
export const POST_MAX_LENGTH = 500;

// チャットメッセージの最大文字数（DB の CHECK 制約と揃える）
export const COMMENT_MAX_LENGTH = 500;

// Postgres のエラーコード
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_CHECK_VIOLATION = "23514";
