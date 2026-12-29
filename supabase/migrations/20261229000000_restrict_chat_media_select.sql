-- 投稿やアカウントの削除後に Storage に残ったチャットの画像・動画を、新たに閲覧できないようにする。
-- 閲覧（SELECT）を、ファイルを添付したコメントが存在する場合だけに絞る。
-- ・残ったファイルそのものは消えない。
-- ・発行済みの署名付きURLは、期限（アプリが発行するものは1時間）が切れるまで有効。
-- ・公開バケットの avatars は対象外。
-- 途中で失敗しても、原因を直してからこのファイルをそのまま再実行できる。

-- ファイルのパスからコメントを探すための索引（添付のないコメントは含めない）
create index if not exists comments_media_path_idx
on "public"."comments" (media_path)
where media_path is not null;

-- 未ログイン（ゲスト）：コメントに添付されているファイルのみ
alter policy "Guests can view chat media"
on "storage"."objects"
using (
  bucket_id = 'chat-media'
  and exists (
    select 1
    from public.comments as c
    where c.media_path = objects.name
  )
);

-- ログイン済み：自分のフォルダのファイル、またはコメントに添付されているファイル
-- 自分のフォルダを残すのは、Storage の remove() に SELECT 権限も必要なため。
-- アプリはコメントの行を先に消してからファイルを消すので、残さないと本人が削除できなくなる。
alter policy "Authenticated users can view chat media"
on "storage"."objects"
using (
  bucket_id = 'chat-media'
  and (
    (storage.foldername(objects.name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.comments as c
      where c.media_path = objects.name
    )
  )
);

-- 元に戻す場合は、以下を新しいマイグレーションとして実行する（ここでは実行しない）。
--
-- alter policy "Guests can view chat media"
-- on "storage"."objects"
-- using (bucket_id = 'chat-media');
--
-- alter policy "Authenticated users can view chat media"
-- on "storage"."objects"
-- using (bucket_id = 'chat-media');
--
-- drop index if exists public.comments_media_path_idx;
