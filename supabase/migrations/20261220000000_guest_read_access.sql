-- ゲスト（未ログイン）でも投稿一覧・チャット・他人のプロフィールを閲覧できるようにする。
-- 閲覧（SELECT）のみを anon に許可し、書き込み系のポリシーは authenticated のまま。
-- saved_chats は本人専用のため対象外。

create policy "Guests can view posts"
on "public"."posts"
as permissive
for select
to anon
using (true);

create policy "Guests can view comments"
on "public"."comments"
as permissive
for select
to anon
using (true);

create policy "Guests can view empathies"
on "public"."empathies"
as permissive
for select
to anon
using (true);

create policy "Guests can view tags"
on "public"."tags"
as permissive
for select
to anon
using (true);

create policy "Guests can view post_tags"
on "public"."post_tags"
as permissive
for select
to anon
using (true);

create policy "Guests can view profiles"
on "public"."profiles"
as permissive
for select
to anon
using (true);

-- チャットの画像・動画（署名付きURLの発行に SELECT が必要）
create policy "Guests can view chat media"
on "storage"."objects"
as permissive
for select
to anon
using (bucket_id = 'chat-media');
