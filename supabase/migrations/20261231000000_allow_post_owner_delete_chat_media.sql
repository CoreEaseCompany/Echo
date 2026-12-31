-- 投稿者が投稿を削除するときに、そのチャットに添付された画像・動画を、
-- ほかのユーザーが送ったものも含めて Storage から削除できるようにする。
-- ・既存の「Users can delete own chat media」（自分のフォルダのファイル）は変更しない。
--   どちらかの条件を満たせば削除できる。
-- ・コメントの行で判定するため、アプリは投稿（とコメント）より先にファイルを削除する。
-- ・remove() には SELECT 権限も必要だが、コメントに添付されているファイルは
--   「Authenticated users can view chat media」で許可済み。
-- あわせて、Storage が受け付けないパスを comments に登録できないようにする。
-- 途中で失敗しても、原因を直してからこのファイルをそのまま再実行できる。
-- このファイルを適用してから、アプリ（lib/posts.ts の変更）をデプロイすること。

-- ============================================================
-- 1. 投稿者による削除を許可する
-- ============================================================

drop policy if exists "Post owners can delete chat media" on "storage"."objects";

-- 自分の投稿のコメントに添付されているファイルのみ
create policy "Post owners can delete chat media"
on "storage"."objects"
as permissive
for delete
to authenticated
using (
  bucket_id = 'chat-media'
  and exists (
    select 1
    from public.comments as c
    join public.posts as p on p.id = c.post_id
    where c.media_path = objects.name
      and p.user_id = (select auth.uid())
  )
);

-- ============================================================
-- 2. comments.media_path の形式を、アプリが作るパスと同じものに限定する
--    既存の comments_media_path_owner_check は先頭（user_id/post_id/）しか見ないため、
--    極端に長いパスや使えない文字を含むパスを API から直接登録できてしまう。
--    1件でもあると Storage の remove() がリクエスト全体のエラーになり、
--    投稿者が投稿を削除できなくなる。
--
--    許可する形式：{user_id}/{post_id}/{uuid（小文字）}.{拡張子}
--    拡張子は lib/chatMedia.ts の MEDIA_RULES と同じ。増やすときは両方を変える。
--
--    形式に合わない media_path を持つ行が1件でもあると、この追加は失敗する。
--    適用前の確認用（0件なら適用できる）：
--
--    select id, user_id, post_id, left(media_path, 200) as media_path
--    from public.comments
--    where media_path is not null
--      and media_path !~ (
--        '^' || user_id::text || '/' || post_id::text
--        || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
--        || '[.](jpg|png|webp|gif|mp4|webm|mov)$'
--      );
-- ============================================================

alter table "public"."comments"
  drop constraint if exists comments_media_path_format_check;

alter table "public"."comments"
  add constraint comments_media_path_format_check
  check (
    media_path is null
    or media_path ~ (
      '^' || user_id::text || '/' || post_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
      || '[.](jpg|png|webp|gif|mp4|webm|mov)$'
    )
  );

-- 元に戻す場合は、以下を新しいマイグレーションとして実行する（ここでは実行しない）。
-- 戻すと、ほかのユーザーの添付が残っている投稿は、アプリから削除できなくなる
-- （ファイルが残る場合は投稿を消さないため）。lib/posts.ts の処理も合わせて戻すこと。
--
-- drop policy if exists "Post owners can delete chat media" on "storage"."objects";
--
-- alter table "public"."comments"
--   drop constraint if exists comments_media_path_format_check;
