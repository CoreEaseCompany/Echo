// アプリ全体で共有するデータ型

export type Tag = {
  id: number;
  name: string;
};

export type Post = {
  id: number;
  user_id: string;
  content: string;
  created_at: string;
};

export type Profile = {
  user_id: string;
  username: string | null;
  bio: string | null;
  // Storage バケット avatars 上のパス（NULL は色アイコン）
  avatar_path: string | null;
};

export type ChatMediaType = "image" | "video";

export type Comment = {
  id: number;
  user_id: string;
  content: string;
  created_at: string;
  media_path: string | null;
  media_type: ChatMediaType | null;
};

export type Empathy = {
  id: number;
  user_id: string;
};

export type PostWithEmpathies = Post & {
  empathies: Empathy[];
};
