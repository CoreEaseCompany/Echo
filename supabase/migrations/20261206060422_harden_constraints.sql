-- 画面（ブラウザ）のチェックは開発者ツールから回避できるため、
-- データベース側でも同じルールを強制する。

-- ============================================================
-- 1. created_at（作成日時）をクライアントから指定できないようにする
--    タイムラインは created_at 順なので、未来の日付を入れると
--    自分の投稿を一番上に固定できてしまう。
-- ============================================================

-- INSERT 時：送られてきた値を無視して、常にサーバーの現在時刻にする
CREATE OR REPLACE FUNCTION public.force_created_at_now()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.created_at := now();
  RETURN NEW;
END;
$$;

-- UPDATE 時：created_at は変更させず、元の値のままにする
CREATE OR REPLACE FUNCTION public.keep_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END;
$$;

CREATE TRIGGER posts_force_created_at
  BEFORE INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.force_created_at_now();

CREATE TRIGGER posts_keep_created_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.keep_created_at();

CREATE TRIGGER comments_force_created_at
  BEFORE INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.force_created_at_now();

CREATE TRIGGER empathies_force_created_at
  BEFORE INSERT ON public.empathies
  FOR EACH ROW EXECUTE FUNCTION public.force_created_at_now();

CREATE TRIGGER saved_chats_force_created_at
  BEFORE INSERT ON public.saved_chats
  FOR EACH ROW EXECUTE FUNCTION public.force_created_at_now();

-- profiles の created_at も作成時の値から変えられないようにする
CREATE TRIGGER profiles_force_created_at
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.force_created_at_now();

CREATE TRIGGER profiles_keep_created_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.keep_created_at();

-- ============================================================
-- 2. ユーザー名・自己紹介の文字数制限（画面の maxLength と同じ値）
--    既存データが制限を超えていると、このマイグレーションは失敗する。
-- ============================================================

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_length_check
  CHECK (username IS NULL OR char_length(username) <= 30);

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_bio_length_check
  CHECK (bio IS NULL OR char_length(bio) <= 200);

-- ============================================================
-- 3. 使っていない権限を外す
--    ・ポリシーはすべて authenticated（ログイン済み）向けなので、
--      anon（未ログイン）には書き込み権限は不要。
--    ・TRUNCATE（テーブルの全行削除）は RLS が効かないため、
--      アプリで使わない権限は誰からも外しておく。
-- ============================================================

REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON public.comments, public.empathies, public.post_tags, public.posts,
     public.profiles, public.saved_chats, public.tags
  FROM anon;

REVOKE TRUNCATE
  ON public.comments, public.empathies, public.post_tags, public.posts,
     public.profiles, public.saved_chats, public.tags
  FROM authenticated;
