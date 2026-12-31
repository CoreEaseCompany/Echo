# DATABASE.md

# Echo - データベース設計書

## 1. 概要

### 1.1 目的

本ドキュメントは、匿名SNS「Echo」で使用するデータベースの構造、テーブル間のリレーション、アクセス制御、データ操作方針を定義する。

Claude Codeなどの開発支援ツールは、データベースに関係する実装・修正・リファクタリングを行う際、本ドキュメントを参照すること。

### 1.2 データベース構成

- DBMS：PostgreSQL
- BaaS：Supabase
- 認証：Supabase Auth
- アクセス制御：Row Level Security（RLS）

Supabaseが提供するPostgreSQLデータベースを利用する。

### 1.2.1 実DB調査の反映状況

本ドキュメントは、2026-12-20時点のSupabase実DB調査結果（Supabase MCPによる読み取り専用の確認）を反映している。

- 調査対象：アプリケーション用の`public`スキーマ（全7テーブル、RLSはすべて有効）の列・制約・外部キー・RLSポリシー（名前を含む）・インデックス・トリガー・関数・テーブル権限、`storage.buckets`と`storage.objects`のポリシー、Realtimeのpublication、Supabase Advisorsの指摘
- 調査対象外：`auth`など他のSupabase管理スキーマの詳細、レコードの内容

以下の機能のSQLは実DBに適用済みで、適用後の状態も上記の調査で確認している。

- チャットでの画像・動画投稿機能（`docs/plans/features/chat-media-upload.md`）：`comments`への列（`media_path` / `media_type`）とCHECK制約の追加、`comments_content_check`の置き換え、Storageバケット`chat-media`と`storage.objects`のポリシー
- プロフィールアイコン画像機能（`docs/plans/features/profile-icon-image.md`）：`profiles.avatar_path`とCHECK制約`profiles_avatar_path_owner_check`、Storageバケット`avatars`と`storage.objects`のポリシー
- チャット保存機能（`docs/plans/features/saved-chats.md`）：テーブル`saved_chats`（複合主キー`(user_id, post_id)`、外部キーはON DELETE CASCADE）とRLSポリシー

上記の調査後に、ゲスト閲覧用のマイグレーション`20261220000000_guest_read_access.sql`（`anon`向けのSELECTポリシーの追加）を実DBに適用した。2026-12-29の実DB調査で、適用履歴とポリシーの内容がマイグレーションのSQLと一致することを確認済み（「5.5」の「ゲスト閲覧用（anon）」参照）。

続けて、`20261229000000_restrict_chat_media_select.sql`（チャットメディアのSELECTポリシーの限定と、`comments.media_path`の部分インデックスの追加）を実DBに適用した。2026-12-29の実DB調査で、適用履歴・ポリシーの条件・インデックスがマイグレーションのSQLと一致することを確認済み。本ドキュメントの該当箇所には「`restrict_chat_media_select`」と付記している。

`20261231000000_allow_post_owner_delete_chat_media.sql`（投稿者による、自分の投稿のチャットメディアの削除を許可するDELETEポリシーと、`comments.media_path`の形式を限定するCHECK制約`comments_media_path_format_check`の追加）は、2026-12-31に実DBへ適用済み（設定の一致も確認済み）。新しい環境では、**このマイグレーションを先に適用してから、アプリをデプロイする。**逆にすると、適用するまで、ほかのユーザーの添付がある投稿を削除できない。本ドキュメントの該当箇所には「`allow_post_owner_delete_chat_media`」と付記している。

### 1.2.2 マイグレーション

マイグレーションファイルは`supabase/migrations/`にある（`20261231000000`まで、実DBの適用履歴と一致。2026-12-31確認）。

| バージョン | ファイル | 内容 |
|---|---|---|
| 20261203150057 | `20261203150057_remote_schema.sql` | 既存の実DBスキーマを取り込んだもの |
| 20261206060422 | `20261206060422_harden_constraints.sql` | `created_at`を固定するトリガー、`profiles`の文字数CHECK制約、`anon`の書き込み権限と`TRUNCATE`権限の取り消し |
| 20261220000000 | `20261220000000_guest_read_access.sql` | ゲスト（未ログイン）閲覧用に、`saved_chats`を除く6テーブルとStorageの`chat-media`へ`anon`向けのSELECTポリシーを追加 |
| 20261229000000 | `20261229000000_restrict_chat_media_select.sql` | `chat-media`のSELECTポリシーを、コメントに添付されているファイル（`authenticated`は自分のフォルダのファイルも可）に限定。`comments.media_path`の部分インデックスを追加 |
| 20261231000000 | `20261231000000_allow_post_owner_delete_chat_media.sql` | `chat-media`に、自分の投稿のコメントに添付されているファイルを投稿者が削除できるDELETEポリシーを追加。`comments.media_path`の形式を限定するCHECK制約を追加 |

スキーマを変更する場合は、新しいマイグレーションファイルとして追加する。

### 1.3 基本方針

- ユーザー情報はSupabase Authで管理する。
- アプリケーション固有のプロフィール情報はprofilesで管理する。
- 投稿・コメント・共感などはそれぞれ独立したテーブルで管理する。
- 投稿とタグの関係は中間テーブルで管理する。
- 各テーブルでRLSを有効にする。
- ユーザー本人以外が本人限定データを操作できないようにする。
- 関連データの整合性は外部キー制約で確保する。

---

# 2. テーブル一覧

現在使用している主なテーブルは以下の7つ。

| テーブル名 | 役割 |
|---|---|
| posts | 投稿情報 |
| profiles | ユーザープロフィール |
| comments | コメント |
| empathies | 投稿への共感 |
| tags | タグ情報 |
| post_tags | 投稿とタグの中間テーブル |
| saved_chats | ユーザーが保存したチャット（投稿）（「3.10 saved_chats」参照） |

認証情報はSupabase Authの`auth.users`で管理する。

テーブルとは別に、チャットの画像・動画はSupabase Storageのバケット`chat-media`で管理する（「3.8 Storage（chat-media）」参照）。プロフィールのアイコン画像はバケット`avatars`で管理する（「3.9 Storage（avatars）」参照）。

---

# 3. テーブル定義

## 3.1 auth.users

Supabase Authが管理するユーザー情報。

アプリケーション側で独自に認証情報を保存しない。

主な利用カラム：

| カラム | 型 | 説明 |
|---|---|---|
| id | uuid | ユーザーID（主キー） |
| email | text | メールアドレス |

※Supabase Authが管理するテーブルであり、実際のカラム構成はSupabaseの仕様に従う。

### 利用方法

- ユーザー登録時にSupabase Authがユーザーを作成する。
- ログイン時に認証情報を検証する。
- `id`を各テーブルの`user_id`と関連付ける。
- `auth.uid()`によって現在ログインしているユーザーを判定する。

---

## 3.2 posts（投稿）

ユーザーが作成した投稿を管理する。

### テーブル定義

```sql
create table posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz default now()
);
```

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | bigint | PK | 投稿ID |
| user_id | uuid | FK / NOT NULL | 投稿者のユーザーID |
| content | text | NOT NULL / CHECK | 投稿本文（500文字以下・空白のみ不可 / `posts_content_check`） |
| created_at | timestamptz | DEFAULT now()（NULL可） | 投稿日時。INSERT時はトリガーでサーバー時刻に固定、UPDATEでは変更不可（「7.6 トリガー・関数」参照） |

```sql
alter table posts
  add constraint posts_content_check
  check (
    char_length(content) <= 500
    and btrim(content, E' \t\n\r　') <> ''
  );
```

※上記の CHECK 制約は本番DBに適用済み（実DB調査で確認）。

### リレーション

- auth.users.id → posts.user_id
- 1ユーザーが複数の投稿を作成できる。
- 1投稿は1人のユーザーに属する。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 自分のユーザーIDを指定した場合のみ |
| UPDATE | 自分の投稿のみ |
| DELETE | 自分の投稿のみ |

### 注意事項

- 投稿内容は空文字・空白のみを登録しない。
- フロントエンドで入力値を検証する。
- データベース側のRLSでも操作権限を制御する。
- 投稿削除時は外部キー制約による関連データの削除を考慮する。

---

## 3.3 profiles（プロフィール）

ユーザーのプロフィール情報を管理する。

### テーブル定義

```sql
create table profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  bio text,
  avatar_path text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint profiles_avatar_path_owner_check
    check (avatar_path is null or avatar_path like user_id::text || '/%'),
  constraint profiles_username_length_check
    check (username is null or char_length(username) <= 30),
  constraint profiles_bio_length_check
    check (bio is null or char_length(bio) <= 200)
);
```

※`profiles_username_length_check`と`profiles_bio_length_check`はマイグレーション`harden_constraints`で追加。

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| user_id | uuid | PK / FK | ユーザーID |
| username | text | UNIQUE / CHECK / NULL可 | ユーザー名（30文字以内） |
| bio | text | CHECK / NULL可 | 自己紹介（200文字以内） |
| avatar_path | text | NULL可 / 所有者チェック | Storage`avatars`上のアイコン画像のパス（`{user_id}/{uuid}.jpg`）。NULLならユーザーIDから決まる色アイコンを表示 |
| created_at | timestamptz | DEFAULT now() | 作成日時（トリガーで固定。「7.6」参照） |
| updated_at | timestamptz | DEFAULT now() | 更新日時（アプリがupsert時に設定） |

### リレーション

- auth.users.id → profiles.user_id
- 1ユーザーにつき1プロフィール。
- user_idを主キーとして使用する。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 自分のプロフィールのみ |
| UPDATE | 自分のプロフィールのみ |
| DELETE | 不可（DELETEポリシーなし） |

### プロフィールの仕様

- usernameはユーザー間で重複できない。
- usernameは最大30文字（アプリ側の検証と、DB側のCHECK制約`profiles_username_length_check`）。
- bioは最大200文字（アプリ側の検証と、DB側のCHECK制約`profiles_bio_length_check`）。
- usernameは必須入力（アプリ側の検証のみ。DB側はNULLを許可している）。
- プロフィール更新にはupsertを使用している。
- usernameが重複した場合、PostgreSQLの一意制約違反（23505）を処理する。
- `avatar_path`は自分の`user_id`フォルダのパスのみ設定できる（`profiles_avatar_path_owner_check`）。
- アイコン画像を変更していない場合、upsertに`avatar_path`を含めない（既存値を上書きしないため）。

### 注意事項

- `updated_at`を自動更新するトリガーはない（実DBで確認済み）。プロフィール保存時にアプリ（`app/profile/page.tsx`）がupsertの値として現在時刻を設定している。
- `created_at`はトリガーにより作成時の値から変更できない（「7.6 トリガー・関数」参照）。

---

## 3.4 comments（コメント）

投稿に対するコメントを管理する。

### テーブル定義

```sql
create table comments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id bigint not null references posts(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  media_path text,
  media_type text
);

-- 本文：500文字以下。空白のみは不可（ただしメディア付きなら空文字を許可）
alter table comments
  add constraint comments_content_check
  check (
    char_length(content) <= 500
    and (
      btrim(content, E' \t\n\r　') <> ''
      or (content = '' and media_path is not null)
    )
  );

-- メディア種別は image / video のみ
alter table comments
  add constraint comments_media_type_check
  check (media_type in ('image', 'video'));

-- media_path と media_type は両方あるか、両方ないか
alter table comments
  add constraint comments_media_pair_check
  check ((media_path is null) = (media_type is null));

-- 自分のユーザーID・同じ投稿IDのフォルダ以外のファイルを参照させない
alter table comments
  add constraint comments_media_path_owner_check
  check (
    media_path is null
    or media_path like user_id::text || '/' || post_id::text || '/%'
  );

-- パス全体を、アプリが作る形式（{user_id}/{post_id}/{uuid}.{拡張子}）に限定する
-- （allow_post_owner_delete_chat_media で追加）
alter table comments
  add constraint comments_media_path_format_check
  check (
    media_path is null
    or media_path ~ (
      '^' || user_id::text || '/' || post_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
      || '[.](jpg|png|webp|gif|mp4|webm|mov)$'
    )
  );
```

※`media_path` / `media_type`と3つのメディア関連CHECK制約、および`comments_content_check`の置き換え（旧制約をDROPして再作成）は、チャット画像・動画投稿機能のSQLとして実行済み。上記の制約名はそのSQLで指定した名前。

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | bigint | PK | コメントID |
| user_id | uuid | FK / NOT NULL | コメント投稿者 |
| post_id | bigint | FK / NOT NULL | コメント対象の投稿 |
| content | text | NOT NULL / CHECK | コメント本文（500文字以下。空白のみ不可。メディア付きの場合のみ空文字`''`可） |
| created_at | timestamptz | NOT NULL / DEFAULT now() | 投稿日時 |
| media_path | text | NULL可 / CHECK | 添付メディアのStorage上のパス（`{user_id}/{post_id}/{uuid}.{ext}`） |
| media_type | text | NULL可 / CHECK | 添付メディアの種別（`image` / `video`） |

### メディア添付の仕様

- 1コメント（メッセージ）につき添付できるメディアは最大1件。複数送る場合は複数のコメントとして送信する。
- メディアのみのコメントは`content = ''`、`media_path`・`media_type`を設定して登録する。
- `media_path`と`media_type`は両方設定するか、両方NULLにする（`comments_media_pair_check`）。
- `media_path`は`{user_id}/{post_id}/`で始まる必要があり、自分以外のフォルダや別の投稿のフォルダを参照できない（`comments_media_path_owner_check`）。
- `media_path`は全体が`{user_id}/{post_id}/{uuid（小文字）}.{拡張子}`に一致する必要がある（`comments_media_path_format_check`）。拡張子は`jpg` / `png` / `webp` / `gif` / `mp4` / `webm` / `mov`のみ。Storageが受け付けないパスが登録されると、投稿の削除時にファイルの削除がエラーになり、投稿を削除できなくなるため。
- 拡張子を増やすときは、`lib/chatMedia.ts`の`MEDIA_RULES`とこの制約の両方を変更する。
- 実ファイルは非公開バケット`chat-media`に保存する（「3.8 Storage（chat-media）」参照）。
- 投稿画面（`posts`）では画像・動画を添付できない。
- 既存のコメントは`media_path` / `media_type`がNULLのまま。

### リレーション

- auth.users.id → comments.user_id
- posts.id → comments.post_id
- 1ユーザーは複数のコメントを作成できる。
- 1投稿は複数のコメントを持つ。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 自分のユーザーIDを指定した場合のみ |
| UPDATE | 不可（UPDATEポリシーなし） |
| DELETE | 自分のコメントのみ |

### 注意事項

- コメントは対象となる投稿に紐付ける。
- 投稿削除時は関連コメントも削除される。
- コメント投稿者のusernameはprofilesから取得する。
- コメントを削除しても、Storage上のファイルは自動では削除されない。アプリ側で`media_path`のファイルも削除する。
- 投稿をアプリから削除するときは、アプリがチャット内の添付ファイルを先にすべて削除する（「6.3 投稿の削除」参照）。
- アカウント削除や、管理画面・SQLから投稿やコメントを直接削除した場合は、Storage上のファイルが残る（孤立ファイル）。残ったファイルは、本人以外は新たに閲覧できない（`restrict_chat_media_select`。「3.8 Storage（chat-media）」参照）。
- コメントのUPDATEポリシーがないため、送信後にメディアを差し替えることはできない。
- `comments`はRealtimeのpublication（`supabase_realtime`）に登録されている。Realtimeで購読できるのは`public`スキーマでは`comments`のみ。
- `created_at`はINSERT時にトリガーでサーバー時刻に固定される（「7.6 トリガー・関数」参照）。

---

## 3.5 empathies（共感）

ユーザーが投稿に対して行った共感を管理する。

### テーブル定義

```sql
create table empathies (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id bigint not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, post_id)
);
```

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | bigint | PK | 共感ID |
| user_id | uuid | FK / NOT NULL | 共感したユーザー |
| post_id | bigint | FK / NOT NULL | 共感対象の投稿 |
| created_at | timestamptz | NOT NULL / DEFAULT now() | 共感日時 |

### リレーション

- auth.users.id → empathies.user_id
- posts.id → empathies.post_id
- 1ユーザーは複数の投稿に共感できる。
- 1投稿は複数のユーザーから共感される。

### 一意制約

```sql
unique(user_id, post_id)
```

同じユーザーが同じ投稿に複数回共感することを防止する。

※実DBに制約`empathies_user_id_post_id_key`として存在することを確認済み。重複してINSERTすると一意制約違反（23505）になる。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 自分のユーザーIDを指定した場合のみ |
| UPDATE | 不可（UPDATEポリシーなし） |
| DELETE | 自分の共感のみ |

### 共感の仕様

- 共感ボタンを押すと共感を登録する。
- すでに共感済みの場合は解除する。
- 共感数は対象投稿のempathies件数で管理する。
- 共感数を別カラムで保持する設計にはしていない。

---

## 3.6 tags（タグ）

投稿に設定できるタグのマスターデータを管理する。

### テーブル定義

```sql
create table tags (
  id bigint generated always as identity primary key,
  name text not null unique
);
```

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | bigint | PK | タグID |
| name | text | NOT NULL / UNIQUE | タグ名 |

### 初期データ

```sql
insert into tags (name)
values
  ('恋愛'),
  ('人間関係'),
  ('仕事'),
  ('学校'),
  ('家族'),
  ('日常'),
  ('将来'),
  ('その他')
on conflict (name) do nothing;
```

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 不可（書き込みポリシーなし） |
| UPDATE | 不可（書き込みポリシーなし） |
| DELETE | 不可（書き込みポリシーなし） |

### 注意事項

- クライアント（authenticated）からはタグの作成・編集・削除ができない。タグの追加・変更はSQLエディタ等で行う。
- ユーザーがタグを作成・編集する機能が必要になった場合は、権限設計（ポリシー追加）を別途検討する。
- タグはマスターデータとして扱う。
- 投稿に設定するタグはtagsに存在するものから選択する。
- タグ名は重複できない。
- 現在の投稿作成画面では複数タグを選択できる。

---

## 3.7 post_tags（投稿とタグの中間テーブル）

投稿とタグの多対多の関係を管理する。

### テーブル定義

```sql
create table post_tags (
  post_id bigint not null references posts(id) on delete cascade,
  tag_id bigint not null references tags(id) on delete cascade,
  primary key (post_id, tag_id)
);
```

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| post_id | bigint | PK / FK / NOT NULL | 投稿ID |
| tag_id | bigint | PK / FK / NOT NULL | タグID |

### リレーション

- posts.id → post_tags.post_id
- tags.id → post_tags.tag_id
- 1投稿に複数のタグを設定できる。
- 1タグを複数の投稿に設定できる。

### 主キー

```sql
primary key (post_id, tag_id)
```

同じ投稿に同じタグを複数回登録することを防止する。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 自分の投稿に対してのみ |
| UPDATE | 不可（UPDATEポリシーなし。付け替えはDELETE→INSERT） |
| DELETE | 自分の投稿に対してのみ |

### 注意事項

- 投稿削除時は関連するpost_tagsも削除される。
- タグ削除時も関連するpost_tagsが削除される。
- 投稿とタグの関連付けはpost_tagsで管理する。

---

## 3.8 Storage（chat-media）

チャットに投稿された画像・動画を保存するSupabase Storageのバケット。`public`スキーマのテーブルではなく、`storage`スキーマ（`storage.buckets` / `storage.objects`）で管理される。

### バケット定義

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media',
  'chat-media',
  false,
  52428800, -- 50MB（動画の上限。画像の10MBはアプリ側で検証）
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime'
  ]
);
```

| 項目 | 値 | 説明 |
|---|---|---|
| id / name | chat-media | バケット名 |
| public | false | 非公開。表示には署名付きURLが必要 |
| file_size_limit | 52428800（50MB） | 1ファイルの上限。画像の上限10MBはアプリ側で検証する |
| allowed_mime_types | JPEG / PNG / WebP / GIF / MP4 / WebM / QuickTime | クライアント検証を回避されてもサーバー側で拒否する |

### ファイルパス

```text
chat-media/{user_id}/{post_id}/{uuid}.{拡張子}
```

- 1階層目を`user_id`にし、RLSで本人のフォルダにのみ書き込めるようにする。
- この`{user_id}/{post_id}/{uuid}.{拡張子}`が`comments.media_path`に保存される（バケット名は含まない）。
- ファイル名は`crypto.randomUUID()`で生成し、拡張子は元のファイル名ではなくMIMEから決める。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 認証済みユーザー：コメントに添付されているファイルと、自分の`user_id`フォルダのファイル。未ログイン（anon、ゲスト閲覧用）：コメントに添付されているファイルのみ（署名付きURLの発行に必要。`restrict_chat_media_select`） |
| INSERT | 自分の`user_id`フォルダにのみ |
| UPDATE | 不可（UPDATEポリシーなし。上書き・差し替え不可） |
| DELETE | 自分の`user_id`フォルダのファイルと、自分の投稿のコメントに添付されているファイル（後者は`allow_post_owner_delete_chat_media`） |

### 注意事項

- コメントに添付されている画像・動画は、認証済みユーザーと未ログイン（ゲスト）が閲覧できる。URLは期限付きの署名付きURLで発行する（有効期限は1時間を想定）。
- 実ファイルを持つコメントを削除したときは、アプリ側でStorageのファイルも削除する（DBのON DELETE CASCADEはStorageのファイルに及ばない）。
- 投稿をアプリから削除するときは、アプリがチャット内のファイルを、ほかのユーザーが送ったものも含めて先に削除する（「6.3 投稿の削除」参照）。DELETEポリシーはコメントの行で判定するため、投稿を先に消すとほかのユーザーのファイルを削除できなくなる。
- 次の場合は、ファイルがStorageに残る（既知の制約）。`restrict_chat_media_select`は閲覧を制限するもので、残ったファイルそのものは消えない。
  - アカウントの削除（退会）。退会したユーザーが送ったファイルと、そのユーザーの投稿のチャットにほかのユーザーが送ったファイルの両方が残る。
  - 管理画面やSQL、APIから、投稿やコメントを直接削除した場合。
  - 投稿の削除処理の途中（添付の一覧を取得してから投稿が消えるまで）に、新しく添付されたファイル。
  - コメントの削除時に、Storageの削除が失敗した場合（失敗はログのみ）。
- 残ったファイルの閲覧は次のとおり。
  - 対応するコメントがなくなると、本人以外は署名付きURLを新たに発行できない。
  - アップロードした本人は、自分のフォルダのファイルを引き続き閲覧できる。
  - コメントが消える前に発行された署名付きURLは、期限（アプリが発行するものは1時間）が切れるまで有効。期限は発行時にクライアントが指定する値のため、APIを直接呼び出して長い期限で発行されたURLは、その期限まで有効。
- SELECTで自分のフォルダを許可しているのは、Storageの`remove()`にSELECT権限も必要なため。アプリはコメントの行を先に削除してからファイルを削除するので、許可しないと本人がファイルを削除できなくなる。
- JPEG / PNG / WebPはアップロード前にブラウザ側のCanvasで再エンコードし、EXIFなどのメタデータを除去する。GIF・動画のメタデータは除去されない。
- Service Role Keyは使用しない。アップロード・削除はauthenticatedロール、署名URL発行はauthenticatedロールまたはanonロール（ゲスト）のRLS経由で行う。

---

## 3.9 Storage（avatars）

プロフィールのアイコン画像を保存するSupabase Storageの公開バケット。

### バケット定義

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  1048576, -- 1MB（256pxのJPEGは数十KB。余裕を持たせた上限）
  array['image/jpeg']
);
```

| 項目 | 値 | 説明 |
|---|---|---|
| id / name | avatars | バケット名 |
| public | true | 公開。表示には公開URL（`getPublicUrl`）を使う。URLを知っていれば未ログインでも閲覧できる |
| file_size_limit | 1048576（1MB） | 1ファイルの上限 |
| allowed_mime_types | JPEG | アプリ側で256×256pxのJPEGに変換してからアップロードする |

### ファイルパス

```text
avatars/{user_id}/{uuid}.jpg
```

- 1階層目を`user_id`にし、RLSで本人のフォルダにのみ書き込めるようにする。
- この`{user_id}/{uuid}.jpg`が`profiles.avatar_path`に保存される（バケット名は含まない）。
- 公開URLのキャッシュで古い画像が表示されないよう、保存のたびに`crypto.randomUUID()`で新しいファイル名にする（上書きしない）。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 自分の`user_id`フォルダのみ（`remove()`に必要。公開URLでの表示はRLSを通らない） |
| INSERT | 自分の`user_id`フォルダにのみ |
| UPDATE | 不可（UPDATEポリシーなし） |
| DELETE | 自分の`user_id`フォルダのファイルのみ |

### 注意事項

- 画像は公開URLで配信されるため、未ログインでも閲覧できる。プロフィール画面に、個人を特定できる画像を設定しないよう注意文を表示している。
- アップロード前にブラウザ側のCanvasで中央を正方形に切り抜き、256×256pxのJPEG（品質0.9、透過部分は白）に変換する。この再エンコードによりEXIFなどのメタデータは除去される。
- 画像の差し替え・削除時は、プロフィール更新の成功後にアプリ側で古いファイルを削除する。
- アカウント削除でprofilesが消えても、Storageのファイルは残る（既知の制約）。
- SELECTポリシーを本人フォルダに限定しているのは、他人のフォルダのファイル一覧（`list`）を取得できないようにするため。Storageの`remove()`にはDELETEに加えてSELECT権限も必要なため、本人フォルダのSELECTを許可している。

---

## 3.10 saved_chats（保存したチャット）

ユーザーが保存したチャットルームを管理する。チャットルームは投稿ごとに1つ（`/post/[id]`）のため、保存の単位は投稿（`posts.id`）。メッセージ単位の保存や、保存時点の履歴の複製は行わない。

### テーブル定義

```sql
create table saved_chats (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id bigint not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
```

※上記はチャット保存機能のSQLとして実行済み。

### カラム一覧

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| user_id | uuid | PK / FK / NOT NULL | 保存したユーザー |
| post_id | bigint | PK / FK / NOT NULL | 保存したチャット（投稿） |
| created_at | timestamptz | NOT NULL / DEFAULT now() | 保存日時 |

### リレーション

- auth.users.id → saved_chats.user_id
- posts.id → saved_chats.post_id
- 1ユーザーは複数のチャットを保存できる。
- 1チャット（投稿）は複数のユーザーから保存される。

### 主キー

```sql
primary key (user_id, post_id)
```

同じユーザーが同じチャットを複数回保存することを防止する。保存済みのチャットを再度INSERTすると一意制約違反（23505）になる。

### データ操作

| 操作 | 権限 |
|---|---|
| SELECT | 自分の保存のみ |
| INSERT | 自分のユーザーIDを指定した場合のみ |
| UPDATE | 不可（UPDATEポリシーなし） |
| DELETE | 自分の保存のみ |

### 保存の仕様

- チャット画面の保存ボタンで保存（INSERT）・保存解除（DELETE）を切り替える。
- 保存したチャットの一覧は、保存日時（`created_at`）の新しい順に取得する。
- 一覧の表示には`posts`を外部キー経由で結合取得する。
- 他のテーブルと異なり、SELECTも本人に限定している。どのチャットを保存したかは個人的な情報のため、他のユーザーや未ログイン（ゲスト）からは見えない。
- `posts`は認証済みユーザー全員がSELECTできるため、他人の投稿のチャットも保存できる。

### 注意事項

- 投稿削除・アカウント削除時は、関連する保存データも削除される（ON DELETE CASCADE）。
- 保存データは更新しない。保存・解除はINSERT / DELETEのみで行う。
- Realtimeでの購読は行っていない。

---

# 4. テーブル間のリレーション

## 4.1 ER図

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : has
    AUTH_USERS ||--o{ POSTS : creates
    AUTH_USERS ||--o{ COMMENTS : writes
    AUTH_USERS ||--o{ EMPATHIES : reacts
    AUTH_USERS ||--o{ SAVED_CHATS : saves

    POSTS ||--o{ COMMENTS : has
    POSTS ||--o{ EMPATHIES : receives
    POSTS ||--o{ POST_TAGS : has
    POSTS ||--o{ SAVED_CHATS : saved

    TAGS ||--o{ POST_TAGS : assigned

    AUTH_USERS {
        uuid id PK
        text email
    }

    PROFILES {
        uuid user_id PK,FK
        text username UK
        text bio
        text avatar_path
        timestamptz created_at
        timestamptz updated_at
    }

    POSTS {
        bigint id PK
        uuid user_id FK
        text content
        timestamptz created_at
    }

    COMMENTS {
        bigint id PK
        uuid user_id FK
        bigint post_id FK
        text content
        timestamptz created_at
        text media_path
        text media_type
    }

    EMPATHIES {
        bigint id PK
        uuid user_id FK
        bigint post_id FK
        timestamptz created_at
    }

    TAGS {
        bigint id PK
        text name UK
    }

    POST_TAGS {
        bigint post_id PK,FK
        bigint tag_id PK,FK
    }

    SAVED_CHATS {
        uuid user_id PK,FK
        bigint post_id PK,FK
        timestamptz created_at
    }
```

※AUTH_USERSはSupabase Authが管理するテーブル。上記はアプリケーションで利用する関係を簡略化したもの。

## 4.2 リレーション一覧

| 親テーブル | 子テーブル | 関係 | 外部キー |
|---|---|---|---|
| auth.users | profiles | 1対1 | profiles.user_id |
| auth.users | posts | 1対多 | posts.user_id |
| auth.users | comments | 1対多 | comments.user_id |
| auth.users | empathies | 1対多 | empathies.user_id |
| posts | comments | 1対多 | comments.post_id |
| posts | empathies | 1対多 | empathies.post_id |
| posts | post_tags | 1対多 | post_tags.post_id |
| tags | post_tags | 1対多 | post_tags.tag_id |
| auth.users | saved_chats | 1対多 | saved_chats.user_id |
| posts | saved_chats | 1対多 | saved_chats.post_id |

postsとtagsはpost_tagsを介した多対多の関係。

auth.usersとpostsはsaved_chatsを介した多対多の関係（保存）。

`comments.media_path`はStorageバケット`chat-media`内のファイルパスを指す。外部キーではなく文字列で参照するため、DB側ではファイルの存在や削除は連動しない（「3.8 Storage（chat-media）」参照）。

`profiles.avatar_path`も同様に、Storageバケット`avatars`内のファイルパスを文字列で参照する（「3.9 Storage（avatars）」参照）。

---

# 5. Row Level Security（RLS）

## 5.1 基本方針

全テーブルでRLSを有効にし、ユーザーごとにデータ操作の権限を制御する。

実DB調査により、`public`スキーマの全7テーブルでRLSが有効であることを確認済み。ポリシーはすべてPERMISSIVE、対象ロールは`authenticated`。調査時点では`anon`（未ログイン）向けのポリシーはなかった。

その後、マイグレーション`guest_read_access`で`anon`向けのSELECTポリシー（PERMISSIVE）を追加した。未ログイン（ゲスト）の権限は以下のとおり。

- 閲覧できる：`posts`・`comments`・`empathies`・`tags`・`post_tags`・`profiles`の全行と、Storageの`chat-media`のうちコメントに添付されているファイル（`restrict_chat_media_select`）
- 閲覧できない：`saved_chats`（`anon`向けのポリシーがない）。Storageの`avatars`も`anon`向けのポリシーはないが、公開バケットのため公開URLでの画像表示はできる
- 書き込み（INSERT / UPDATE / DELETE）：すべて不可。`anon`向けの書き込みポリシーはなく、`public`スキーマの7テーブルではテーブル権限も取り消している

### テーブル権限（GRANT）

RLSとは別に、ロールごとのテーブル権限を以下のように絞っている（マイグレーション`harden_constraints`）。

| ロール | 権限 |
|---|---|
| anon | データ操作はSELECTのみ（INSERT / UPDATE / DELETE / TRUNCATEは取り消し済み）。ゲスト閲覧用のSELECTポリシーがある6テーブルは行を取得できる。`saved_chats`には`anon`向けのポリシーがないため、SELECTしても行は返らない |
| authenticated | SELECT / INSERT / UPDATE / DELETE（実際に操作できる範囲はRLSポリシーで制御）。TRUNCATEは取り消し済み（TRUNCATEにはRLSが効かないため） |

### RLSの自動有効化

イベントトリガー`ensure_rls`（関数`public.rls_auto_enable()`）により、`public`スキーマに新しく作成したテーブルではRLSが自動で有効になる（「7.6 トリガー・関数」参照）。ポリシーは自動では作られないため、新しいテーブルには必要なポリシーを明示的に追加すること。

フロントエンド側の表示制御だけではセキュリティを確保できないため、データベース側でも必ず権限を確認する。

## 5.2 RLSの基本構造

```text
User
 |
 v
Supabase Auth
 |
 | 認証済みユーザーのJWT
 v
PostgreSQL
 |
 v
RLS Policy
 |
 | auth.uid()でユーザーIDを取得
 v
操作対象のuser_idと比較
 |
 +---- 一致 ----> 操作許可
 |
 +---- 不一致 --> 操作拒否
```

## 5.3 RLSの有効化

以下のテーブルでRLSを有効にしている（実DBで確認済み）。

```sql
alter table posts enable row level security;
alter table profiles enable row level security;
alter table comments enable row level security;
alter table empathies enable row level security;
alter table tags enable row level security;
alter table post_tags enable row level security;

alter table saved_chats enable row level security;
```

Storageの`storage.objects`はSupabaseがRLSを有効にして管理している（`chat-media`用のポリシーは「5.4」「5.5」参照）。

## 5.4 各テーブルのポリシー方針

### posts

| 操作 | 条件 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | auth.uid() = user_id |
| UPDATE | auth.uid() = user_id |
| DELETE | auth.uid() = user_id |

### profiles

| 操作 | 条件 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | auth.uid() = user_id |
| UPDATE | auth.uid() = user_id（USING / WITH CHECK 両方） |
| DELETE | なし（ポリシーなし＝不可） |

### comments

| 操作 | 条件 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | auth.uid() = user_id |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | auth.uid() = user_id |

### empathies

| 操作 | 条件 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | auth.uid() = user_id |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | auth.uid() = user_id |

### tags

| 操作 | 条件 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | なし（ポリシーなし＝不可） |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | なし（ポリシーなし＝不可） |

### post_tags

| 操作 | 条件 |
|---|---|
| SELECT | 認証済みユーザー・未ログイン（anon、ゲスト閲覧用） |
| INSERT | 関連するposts.user_idがauth.uid()と一致 |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | 関連するposts.user_idがauth.uid()と一致 |

### saved_chats

| 操作 | 条件 |
|---|---|
| SELECT | auth.uid() = user_id（他テーブルと異なり本人のみ） |
| INSERT | auth.uid() = user_id |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | auth.uid() = user_id |

### posts（補足）

| 操作 | 条件 |
|---|---|
| UPDATE | USING / WITH CHECK 両方で auth.uid() = user_id（更新前・更新後とも本人） |

### storage.objects（chat-media）

`bucket_id = 'chat-media'`のオブジェクトに対するポリシー（対象ロールは`authenticated`。SELECTのみ`anon`向けのポリシーもある）。

| 操作 | 条件 |
|---|---|
| SELECT（authenticated） | bucket_id = 'chat-media' かつ（パスの1階層目が auth.uid() と一致、または`media_path`がパスと一致するコメントが存在する） |
| SELECT（anon） | bucket_id = 'chat-media' かつ `media_path`がパスと一致するコメントが存在する |
| INSERT | bucket_id = 'chat-media' かつ パスの1階層目が auth.uid() と一致 |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE（本人） | bucket_id = 'chat-media' かつ パスの1階層目が auth.uid() と一致 |
| DELETE（投稿者） | bucket_id = 'chat-media' かつ `media_path`がパスと一致するコメントが、自分の投稿（posts.user_id = auth.uid()）に存在する（`allow_post_owner_delete_chat_media`） |

※コメントの`media_path`と実ファイルの対応（`{user_id}/{post_id}/`）は`comments_media_path_owner_check`で、パス全体の形式は`comments_media_path_format_check`で保証する。Storage側のINSERTポリシーと本人のDELETEポリシーは1階層目（`user_id`）のみ確認する。

※SELECTの条件は`restrict_chat_media_select`によるもの。`avatars`は公開バケットのため対象外。

### storage.objects（avatars）

`bucket_id = 'avatars'`のオブジェクトに対するポリシー（対象ロールは`authenticated`）。公開バケットのため、公開URLでの閲覧はRLSを通らない。

| 操作 | 条件 |
|---|---|
| SELECT | bucket_id = 'avatars' かつ パスの1階層目が auth.uid() と一致 |
| INSERT | bucket_id = 'avatars' かつ パスの1階層目が auth.uid() と一致 |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | bucket_id = 'avatars' かつ パスの1階層目が auth.uid() と一致 |

## 5.5 RLSポリシーの実装例

以下は実DBに設定されているポリシー。「ゲスト閲覧用（anon）」以外は、ポリシー名・対象操作・対象ロール・USING / WITH CHECKの条件が2026-12-20の実DB調査結果と一致する。「ゲスト閲覧用（anon）」と、`restrict_chat_media_select`で変更した`chat-media`のSELECTポリシーは2026-12-29、`allow_post_owner_delete_chat_media`で追加したDELETEポリシーは2026-12-31の実DB調査で一致を確認した（「1.2.1」参照）。

※`Anyone can view ...`という名前のポリシーも、対象ロールは`authenticated`のみ。未ログインでの閲覧は、別に作成したゲスト閲覧用のポリシー（`Guests can view ...`）で許可している。名前と実際の対象が異なる点に注意する。

### ゲスト閲覧用（anon）

「ログインせずに進む」で未ログインでもホーム・チャット・他人のプロフィールを閲覧できるよう、SELECTのみ`anon`に許可する（`supabase/migrations/20261220000000_guest_read_access.sql`）。書き込み系は`authenticated`のまま。`saved_chats`は対象外。

```sql
create policy "Guests can view posts"      on posts      for select to anon using (true);
create policy "Guests can view comments"   on comments   for select to anon using (true);
create policy "Guests can view empathies"  on empathies  for select to anon using (true);
create policy "Guests can view tags"       on tags       for select to anon using (true);
create policy "Guests can view post_tags"  on post_tags  for select to anon using (true);
create policy "Guests can view profiles"   on profiles   for select to anon using (true);
-- コメントに添付されているファイルのみ（restrict_chat_media_select で条件を追加）
create policy "Guests can view chat media" on storage.objects for select to anon
  using (
    bucket_id = 'chat-media'
    and exists (select 1 from public.comments as c where c.media_path = objects.name)
  );
```

※anon keyは公開値のため、上記テーブルと、`chat-media`のうちコメントに添付されているファイルの内容はAPI経由で誰でも取得できる。

### posts

```sql
-- 認証済みユーザーは投稿を取得できる
create policy "Anyone can view posts"
on posts
for select
to authenticated
using (true);

-- 自分の投稿のみ登録できる
create policy "Authenticated users can insert posts"
on posts
for insert
to authenticated
with check (auth.uid() = user_id);

-- 自分の投稿のみ更新できる
create policy "Users can update own posts"
on posts
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- 自分の投稿のみ削除できる
create policy "Users can delete own posts"
on posts
for delete
to authenticated
using (auth.uid() = user_id);
```

### profiles

```sql
create policy "Anyone authenticated can view profiles"
on profiles
for select
to authenticated
using (true);

create policy "Users can insert own profile"
on profiles
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own profile"
on profiles
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
```

### comments

```sql
create policy "Anyone can view comments"
on comments
for select
to authenticated
using (true);

create policy "Users can insert comments"
on comments
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can delete own comments"
on comments
for delete
to authenticated
using (auth.uid() = user_id);
```

### empathies

```sql
create policy "Anyone can view empathies"
on empathies
for select
to authenticated
using (true);

create policy "Users can insert empathies"
on empathies
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can delete empathies"
on empathies
for delete
to authenticated
using (auth.uid() = user_id);
```

### tags

```sql
create policy "Authenticated users can view tags"
on tags
for select
to authenticated
using (true);
```

### post_tags

```sql
create policy "Authenticated users can view post_tags"
on post_tags
for select
to authenticated
using (true);

create policy "Users can insert tags to own posts"
on post_tags
for insert
to authenticated
with check (
  exists (
    select 1
    from posts
    where posts.id = post_tags.post_id
      and posts.user_id = auth.uid()
  )
);

create policy "Users can delete tags from own posts"
on post_tags
for delete
to authenticated
using (
  exists (
    select 1
    from posts
    where posts.id = post_tags.post_id
      and posts.user_id = auth.uid()
  )
);
```

### saved_chats

```sql
-- 自分の保存のみ取得できる
create policy "Users can view own saved chats"
on saved_chats
for select
to authenticated
using (auth.uid() = user_id);

-- 自分の保存のみ登録できる
create policy "Users can insert own saved chats"
on saved_chats
for insert
to authenticated
with check (auth.uid() = user_id);

-- 自分の保存のみ解除できる
create policy "Users can delete own saved chats"
on saved_chats
for delete
to authenticated
using (auth.uid() = user_id);

-- UPDATE ポリシーは作成しない
```

### storage.objects（chat-media）

```sql
-- ログインユーザーは、コメントに添付されているファイルと自分のフォルダのファイルを閲覧できる
-- （署名付きURLの発行に必要。自分のフォルダは remove() のために許可する）
-- restrict_chat_media_select で条件を追加
create policy "Authenticated users can view chat media"
on storage.objects for select
to authenticated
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

-- 自分のフォルダにのみアップロードできる
create policy "Users can upload own chat media"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'chat-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- 自分のファイルのみ削除できる
create policy "Users can delete own chat media"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'chat-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- 投稿者は、自分の投稿のコメントに添付されているファイルを削除できる
-- allow_post_owner_delete_chat_media で追加
create policy "Post owners can delete chat media"
on storage.objects for delete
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

-- UPDATEポリシーは作成しない（上書き・差し替え不可）
```

### storage.objects（avatars）

```sql
-- 自分のフォルダのみ参照できる（remove() は SELECT 権限も必要なため）
-- 公開URLでの表示には不要。全員に許可すると一覧取得（list）でファイルを列挙できるため本人に限定する
create policy "Users can view own avatars"
on storage.objects for select
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- 自分のフォルダにのみアップロードできる
create policy "Users can upload own avatars"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- 自分のファイルのみ削除できる
create policy "Users can delete own avatars"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- UPDATEポリシーは作成しない（毎回新しいファイル名で保存するため上書き不要）
```

---

# 6. データ操作のルール

## 6.1 投稿の作成

1. ログインユーザーを取得する。
2. 投稿本文を入力する。
3. 入力内容を検証する。
4. postsに投稿を登録する。
5. 登録した投稿IDを取得する。
6. 選択したタグをpost_tagsに登録する。

投稿の登録とタグの登録は現在別々の処理である。

そのため、投稿登録成功後にタグ登録が失敗する可能性がある。

将来的にはRPCやトランザクションを利用した一括処理を検討する。

## 6.2 投稿の編集

1. 投稿者本人であることを確認する。
2. 投稿内容を入力する。
3. 空文字でないことを確認する。
4. postsをUPDATEする。
5. 更新成功後に画面を更新する。

DB側でもRLSによって本人以外の更新を防止する。

## 6.3 投稿の削除

1. 投稿者本人であることを確認する。
2. 対象投稿のcommentsから`media_path`をすべて取得する。
3. Storageから添付ファイルを、ほかのユーザーが送ったものも含めてすべて削除する。
4. postsから対象投稿をDELETEする。
5. 外部キーのON DELETE CASCADEによって関連データを削除する。
6. 画面の投稿一覧を更新する。

2・3に失敗した場合や、ファイルが残っている場合は、投稿を削除せずエラーを表示する。すでに存在しないファイルは削除済みとして扱うため、もう一度削除操作をすれば続きから処理できる。途中で失敗すると、投稿は残ったまま一部の添付ファイルだけが消えていることがある。

関連データ：

- comments
- empathies
- post_tags

コメントに添付されたStorage上の画像・動画は、DBの外部キーでは削除されないため、アプリが投稿より先に削除する。アカウント削除や管理画面からの直接の削除では残る（孤立ファイル。「3.8 Storage（chat-media）」参照）。

## 6.4 共感の追加・解除

1. 対象投稿の共感状態を確認する。
2. 未共感ならempathiesにINSERTする。
3. 共感済みならempathiesからDELETEする。
4. 共感数と状態を更新する。

一意制約`empathies_user_id_post_id_key`によって重複登録を防止する。

## 6.5 コメントの作成

1. ログインユーザーを取得する。
2. 対象投稿IDを取得する。
3. コメント本文を検証する。
4. commentsにINSERTする。
5. コメント一覧を更新する。

### メディア付きコメントの作成

1. 画像・動画を選択し、形式とサイズを検証する（画像10MB・動画50MBまで）。
2. JPEG / PNG / WebPはCanvasで再エンコードしてメタデータを除去する（失敗した場合は元画像をアップロードせずエラーにする）。
3. `chat-media/{user_id}/{post_id}/{uuid}.{拡張子}`にアップロードする。
4. commentsにINSERTする（`content`は空なら`''`、`media_path`・`media_type`を設定）。
5. INSERTに失敗した場合は、アップロードしたファイルを削除する（孤立ファイル防止）。
6. 表示時は`media_path`から署名付きURLを発行する。

### メディア付きコメントの削除

1. commentsから対象コメントをDELETEする（本人のみ）。
2. `media_path`があれば、Storageからもファイルを削除する。Storage削除の失敗はログのみとし、画面上は削除済みとして扱う。

## 6.6 プロフィールの更新

1. ログインユーザーを取得する。
2. usernameとbioを入力する。
3. 入力値を検証する。
4. profilesにupsertする。
5. 更新結果を画面に反映する。

usernameの一意制約に違反した場合はエラーを表示する。

### アイコン画像の変更・削除

アイコン画像の変更・削除は、プロフィールの「保存する」でusername・bioと一緒に確定する。

1. 画像を選択し、形式（JPEG / PNG / WebP）とサイズ（10MBまで）を検証する。
2. Canvasで中央を正方形に切り抜き、256×256pxのJPEG（透過部分は白）に変換する（メタデータも除去される）。
3. 保存時、新しい画像があれば`avatars/{user_id}/{uuid}.jpg`にアップロードする。
4. profilesをupsertする（新しい画像はそのパス、削除は`null`。変更がなければ`avatar_path`を含めない）。
5. upsertに失敗した場合は、アップロードした画像を削除する（孤立ファイル防止）。
6. upsertに成功し画像を差し替え・削除した場合は、古い画像をStorageから削除する（失敗はログのみ）。

## 6.7 チャットの保存・保存解除

1. チャット画面を開いたときに、`saved_chats`から自分の保存状態を取得する。
2. 未保存ならsaved_chatsにINSERTする（一意制約違反23505は保存済みとして扱う）。
3. 保存済みならsaved_chatsから自分の該当行をDELETEする。
4. 保存状態の表示を更新する。

### 保存したチャットの一覧

1. ログインユーザーを取得する。
2. saved_chatsから自分の保存を、postsを結合して保存日時の新しい順に取得する。
3. 投稿者情報（profiles）とタグ情報（post_tags）を取得する。
4. 一覧を表示する。

## 6.8 タグ検索

1. 選択されたタグIDを取得する。
2. post_tagsから該当するpost_idを取得する。
3. postsから該当投稿を取得する。
4. 投稿者情報とタグ情報を取得する。
5. 投稿一覧を更新する。

---

# 7. データ整合性・制約

## 7.1 主キー

各テーブルで主キーを設定する。

- posts.id
- profiles.user_id
- comments.id
- empathies.id
- tags.id
- post_tags (post_id, tag_id)
- saved_chats (user_id, post_id)

## 7.2 外部キー

ユーザー情報はauth.usersに紐付ける。

投稿関連データはpostsに紐付ける。

タグ関連データはtagsに紐付ける。

## 7.3 UNIQUE制約

以下の重複を防止する。

| テーブル | 対象 | 制約名 | 目的 |
|---|---|---|---|
| profiles | username | profiles_username_key | ユーザー名の重複防止 |
| empathies | user_id, post_id | empathies_user_id_post_id_key | 同じ投稿への重複共感防止 |
| tags | name | tags_name_key | タグ名の重複防止 |
| post_tags | post_id, tag_id（主キー） | post_tags_pkey | 同じ投稿への同一タグの重複防止 |
| saved_chats | user_id, post_id（主キー） | saved_chats_pkey | 同じチャットの重複保存防止 |

## 7.3.1 CHECK制約

| テーブル | 制約名 | 内容 |
|---|---|---|
| posts | posts_content_check | 500文字以下・空白のみ不可 |
| comments | comments_content_check | 500文字以下・空白のみ不可（`media_path`があれば空文字を許可） |
| comments | comments_media_type_check | `media_type`は`image` / `video`のみ |
| comments | comments_media_pair_check | `media_path`と`media_type`は両方NULLか両方NOT NULL |
| comments | comments_media_path_owner_check | `media_path`は`{user_id}/{post_id}/`で始まる |
| comments | comments_media_path_format_check | `media_path`は全体が`{user_id}/{post_id}/{uuid}.{拡張子}`に一致する（`allow_post_owner_delete_chat_media`） |
| profiles | profiles_avatar_path_owner_check | `avatar_path`はNULLか`{user_id}/`で始まる |
| profiles | profiles_username_length_check | `username`はNULLか30文字以下 |
| profiles | profiles_bio_length_check | `bio`はNULLか200文字以下 |

## 7.4 NOT NULL制約

以下の項目は必須。

- posts.user_id
- posts.content
- comments.user_id
- comments.post_id
- comments.content（メディアのみの場合は空文字`''`を設定し、NULLにはしない）
- comments.created_at
- empathies.user_id
- empathies.post_id
- empathies.created_at
- tags.name
- post_tags.post_id
- post_tags.tag_id
- saved_chats.user_id
- saved_chats.post_id
- saved_chats.created_at

## 7.5 ON DELETE CASCADE

`public`スキーマのすべての外部キーがON DELETE CASCADEであることを実DBで確認済み。関連する親データが削除された際に子データも削除される。

特に以下に注意する。

- auth.users削除 → 関連するprofiles、posts、comments、empathies、saved_chatsを削除
- posts削除 → 関連するcomments、empathies、post_tags、saved_chatsを削除
- tags削除 → 関連するpost_tagsを削除

## 7.6 トリガー・関数

### created_atの固定（マイグレーション`harden_constraints`）

タイムラインは`created_at`順に並ぶため、クライアントから未来の日時を送ると自分の投稿を先頭に固定できてしまう。これを防ぐため、`created_at`はクライアントから指定できないようにしている。

| 関数 | 内容 |
|---|---|
| `public.force_created_at_now()` | `NEW.created_at := now()`（送られた値を無視してサーバー時刻にする） |
| `public.keep_created_at()` | `NEW.created_at := OLD.created_at`（更新時に元の値を保つ） |

| テーブル | トリガー | タイミング | 関数 |
|---|---|---|---|
| posts | posts_force_created_at | BEFORE INSERT | force_created_at_now |
| posts | posts_keep_created_at | BEFORE UPDATE | keep_created_at |
| comments | comments_force_created_at | BEFORE INSERT | force_created_at_now |
| empathies | empathies_force_created_at | BEFORE INSERT | force_created_at_now |
| profiles | profiles_force_created_at | BEFORE INSERT | force_created_at_now |
| profiles | profiles_keep_created_at | BEFORE UPDATE | keep_created_at |
| saved_chats | saved_chats_force_created_at | BEFORE INSERT | force_created_at_now |

- `comments`・`empathies`・`saved_chats`にはUPDATEポリシーがないため、UPDATE用のトリガーは付けていない。
- アプリから`created_at`を送っても無視される。新しいテーブルで同じルールが必要な場合は、同じトリガーを追加する。
- 関数はどちらも`SECURITY INVOKER`で、`search_path`を空に固定している。
- `profiles.updated_at`を自動更新するトリガーはない（アプリ側で設定する）。

### RLSの自動有効化

| 項目 | 内容 |
|---|---|
| イベントトリガー | `ensure_rls`（`ddl_command_end`。`CREATE TABLE` / `CREATE TABLE AS` / `SELECT INTO`が対象） |
| 関数 | `public.rls_auto_enable()`（`SECURITY DEFINER`） |
| 内容 | `public`スキーマに作成されたテーブルのRLSを自動で有効にする |

※`rls_auto_enable()`は`public`スキーマにあるため、`anon` / `authenticated`からRPC（`/rest/v1/rpc/rls_auto_enable`）として実行できる状態になっている（「9.8 Supabase Advisorsの指摘」参照）。

---

# 8. インデックス・パフォーマンス

実DB調査により、主キーとUNIQUE制約によるインデックス以外に、追加で作成したインデックスはないことを確認済み。

| テーブル | インデックス | 対象 |
|---|---|---|
| posts | posts_pkey | id |
| profiles | profiles_pkey / profiles_username_key | user_id / username |
| comments | comments_pkey | id |
| empathies | empathies_pkey / empathies_user_id_post_id_key | id / (user_id, post_id) |
| tags | tags_pkey / tags_name_key | id / name |
| post_tags | post_tags_pkey | (post_id, tag_id) |
| saved_chats | saved_chats_pkey | (user_id, post_id) |

調査後のマイグレーション`restrict_chat_media_select`で、以下を追加した（「1.2.1」参照）。

| テーブル | インデックス | 対象 | 用途 |
|---|---|---|---|
| comments | comments_media_path_idx | media_path（`media_path is not null`の行のみ） | `chat-media`のSELECTポリシーで、ファイルのパスからコメントを探す |

Supabase Advisors（パフォーマンス）では、以下の外部キーにインデックスがないと指摘されている（INFO。未対応）。

- comments.post_id（`comments_post_id_fkey`）
- comments.user_id（`comments_user_id_fkey`）
- empathies.post_id（`empathies_post_id_fkey`）
- post_tags.tag_id（`post_tags_tag_id_fkey`）
- posts.user_id（`posts_user_id_fkey`）
- saved_chats.post_id（`saved_chats_post_id_fkey`）

以下の検索・結合条件は今後のパフォーマンス改善時に確認する。

| テーブル | 対象カラム | 用途 |
|---|---|---|
| posts | created_at | 投稿日時順の一覧取得 |
| posts | user_id | ユーザー別投稿取得 |
| comments | post_id | 投稿別コメント取得 |
| empathies | post_id | 投稿別共感取得 |
| empathies | user_id | ユーザー別共感取得 |
| post_tags | tag_id | タグ別投稿検索 |
| post_tags | post_id | 投稿別タグ取得 |
| profiles | username | ユーザー名検索 |
| saved_chats | post_id | 投稿削除時のCASCADE |

`saved_chats`のユーザー別の一覧取得は、主キー`(user_id, post_id)`の先頭列`user_id`で絞り込めるため、追加インデックスは作成していない。同様に、`empathies.user_id`はUNIQUE`(user_id, post_id)`、`post_tags.post_id`は主キー`(post_id, tag_id)`の先頭列として利用できる。

主キーやUNIQUE制約によって作成されるインデックスと、追加で作成するインデックスは区別すること。

実際のデータ量やクエリ実行計画を確認せずに、無闇にインデックスを追加しない。

---

# 9. セキュリティ上の注意

## 9.1 RLSを必ず利用する

ユーザーがブラウザから直接Supabase APIを操作できることを前提とする。

フロントエンドでボタンを非表示にするだけでは、権限管理として不十分。

必ずRLSで制御する。

## 9.2 Service Role Key

SupabaseのService Role Keyは強い権限を持つため、クライアント側で使用しない。

NEXT_PUBLIC_が付く環境変数に秘密鍵を設定しない。

## 9.3 ユーザー入力

投稿・コメント・プロフィールなど、ユーザーが入力するデータは適切に検証する。

- 空文字の禁止
- 文字数制限
- 不正なデータ形式の確認
- HTMLやスクリプトの不適切な実行防止

## 9.4 RLSのテスト

以下のケースを確認する。

- 他人の投稿を更新できない。
- 他人の投稿を削除できない。
- 他人のプロフィールを更新できない。
- 他人のコメントを削除できない。
- 他人の共感を解除できない。
- 他人の投稿にタグを追加・削除できない。
- 未認証ユーザーが`posts`・`comments`・`empathies`・`tags`・`post_tags`・`profiles`をSELECTできる（ゲスト閲覧）。
- 未認証ユーザーが`saved_chats`をSELECTしても行が返らない。
- 未認証ユーザーが`public`スキーマの全テーブルでINSERT・UPDATE・DELETEできない。
- 他人の`user_id`フォルダにチャットメディアをアップロードできない。
- 他人のチャットメディアを削除できない。
- 他人のフォルダや別の投稿のフォルダのパスを`media_path`に指定したコメントをINSERTできない。
- `media_type`に`image` / `video`以外を設定できない。
- `media_path`と`media_type`の片方だけを設定したコメントをINSERTできない。
- `media_path`がないのに`content`が空文字のコメントをINSERTできない。
- 許可外のMIMEタイプ、または50MBを超えるファイルを直接アップロードしても拒否される。
- 未認証ユーザーが、コメントに添付されているチャットメディアの署名付きURLを発行できる（ゲスト閲覧）。
- 対応するコメントのないチャットメディアについて、未認証ユーザーと本人以外のログインユーザーが署名付きURLを発行できない（投稿の削除後など。`restrict_chat_media_select`）。
- 対応するコメントがなくても、本人は自分のフォルダのチャットメディアを閲覧・削除できる（`restrict_chat_media_select`）。
- メディア付きコメントを削除すると、Storageのファイルも削除される。
- 未認証ユーザーがチャットメディア・アイコン画像のアップロード・削除をできない。
- 他人の`user_id`フォルダにアイコン画像をアップロード・削除できない。
- 他人のフォルダのパスを`avatar_path`に設定できない。
- JPEG以外、または1MBを超えるファイルを`avatars`に直接アップロードしても拒否される。
- 他人の`avatars`フォルダを一覧取得できない。
- 他人の`user_id`を指定して`saved_chats`にINSERTできない。
- 他人の保存したチャットをSELECT・DELETEできない。
- 同じチャットを2回保存できない（主キー違反）。

## 9.5 実DB調査で判明した注意点

- `tags`には書き込みポリシーがなく、クライアントからタグの作成・編集・削除はできない。
- `comments`・`empathies`にはUPDATEポリシーがなく、RLS経由では更新できない。
- `profiles`にはDELETEポリシーがなく、RLS経由では削除できない。
- `post_tags`にはUPDATEポリシーがない。タグの変更はDELETE→INSERTで行う。
- `empathies`のUNIQUE(user_id, post_id)は`empathies_user_id_post_id_key`として存在する。
- 全テーブルの`created_at`はクライアントから指定できない（「7.6 トリガー・関数」参照）。

## 9.6 チャットメディア（chat-media）に関する注意点

- バケット`chat-media`は非公開。画像・動画は署名付きURL（期限付き）で表示し、公開URLは使用しない。ゲスト閲覧用のSELECTポリシーにより、コメントに添付されているファイルの署名付きURLは未ログインでも発行できる。
- `restrict_chat_media_select`により、対応するコメントのないファイルは本人以外が新たに閲覧できない。発行済みの署名付きURLは期限（アプリが発行するものは1時間）まで有効。公開バケットの`avatars`は対象外。
- JPEG / PNG / WebPは、アップロード前にブラウザ側で再エンコードしてEXIF（位置情報・撮影日時・カメラ情報など）を除去する。サーバー側ではメタデータの除去を保証していない。GIF・動画のメタデータは除去されない。
- Storageにはクライアント側の検証とは別に、バケットの`allowed_mime_types`と`file_size_limit`（50MB）の制限がある。画像の10MB上限はアプリ側の検証のみ（DB・Storage側の制限はない）。
- コメントの削除、投稿やアカウントの削除に伴うStorageファイルの扱いは「3.4 comments」「3.8 Storage（chat-media）」を参照（アカウント削除などで残る孤立ファイルの削除は未対応）。
- 制約名・ポリシー名・バケット設定（非公開・50MB・許可MIMEタイプ）は、2026-12-20の実DB調査で本ドキュメントの記載どおりであることを確認済み（SELECTポリシーの条件は、その後`restrict_chat_media_select`で変更。「1.2.1」参照）。

## 9.7 アイコン画像（avatars）に関する注意点

- バケット`avatars`は公開。URLを知っていれば未ログインでも画像を閲覧できる（ファイル名はランダムなUUID）。
- アップロード前にブラウザ側で256×256pxのJPEGに再エンコードする。サーバー側ではメタデータの除去を保証していない。
- 旧画像の削除に失敗した場合や、アカウント削除時の画像はStorageに残る（孤立ファイル。現時点では未対応）。
- Storageの`remove()`には、`storage.objects`のDELETEとSELECTの両方の権限が必要（`@supabase/storage-js`の`remove()`の説明による）。
- 制約名・ポリシー名・バケット設定（公開・1MB・JPEGのみ）は、2026-12-20の実DB調査で本ドキュメントの記載どおりであることを確認済み。

## 9.8 Supabase Advisorsの指摘（未対応）

2026-12-20時点でSupabase Advisorsが出している指摘。いずれもまだ対応していない。対応する場合はマイグレーションまたはSupabaseの設定変更として行う。

| 種別 | レベル | 指摘 | 内容 |
|---|---|---|---|
| セキュリティ | WARN | anon_security_definer_function_executable / authenticated_security_definer_function_executable | `public.rls_auto_enable()`（SECURITY DEFINER）を`anon` / `authenticated`がRPCとして実行できる。対応案：`EXECUTE`権限を取り消す（イベントトリガーからの実行には影響しない） |
| セキュリティ | WARN | auth_leaked_password_protection | Supabase Authの漏えいパスワード保護（HaveIBeenPwned照合）が無効 |
| パフォーマンス | WARN | auth_rls_initplan | RLSポリシー14個で`auth.uid()`が行ごとに評価される。対応案：`(select auth.uid())`に書き換える |
| パフォーマンス | INFO | unindexed_foreign_keys | インデックスのない外部キーが6つある（「8. インデックス・パフォーマンス」参照） |

---

# 10. 今後の拡張候補

以下は将来の検討事項であり、現時点では実装済みではない。

## 10.1 通報機能

投稿やコメントの通報情報を管理するテーブルを追加する。

候補：

- reports

## 10.2 ブロック機能

ユーザー間のブロック関係を管理するテーブルを追加する。

候補：

- user_blocks

## 10.3 お気に入り・保存機能

チャット（投稿）の保存はテーブル`saved_chats`として実装済み（「3.10 saved_chats」参照）。

チャットとは別に、投稿カードやメッセージ単位の保存などが必要になった場合は、`saved_chats`を流用するか別テーブルにするかを別途検討する。

## 10.4 通知機能

共感やコメントなどの通知を管理するテーブルを追加する。

候補：

- notifications

## 10.5 投稿の非公開・公開範囲

公開範囲を設定する場合はpostsに公開状態を管理するカラムを追加することを検討する。

---

# 11. Claude Codeへのデータベース変更ルール

データベース関連の実装を行う場合は、以下を守ること。

## 11.1 変更前

1. 現在のSupabaseテーブル構造を確認する。
2. 既存のカラム・型・制約を確認する。
3. 外部キーとリレーションを確認する。
4. RLSの有効状態と既存ポリシーを確認する。
5. 関連するフロントエンド実装を確認する。
6. DATABASE.mdとの相違点を確認する。

## 11.2 変更時

- 既存データを不用意に削除しない。
- 既存カラムの型を無断で変更しない。
- 既存のRLSを無効化しない。
- RLSを迂回する実装を行わない。
- 外部キーや制約の整合性を維持する。
- 必要なSQLを提示する。
- 破壊的変更を行う場合は事前にユーザーへ確認する。
- SupabaseのService Role Keyをクライアント側で使用しない。

## 11.3 変更後

- 変更したテーブル・カラムを報告する。
- 追加・変更したRLSポリシーを報告する。
- SQLを提示する。
- 関連するTypeScriptの型定義を更新する。
- 関連する機能が正常に動作するか確認する。
- 本ドキュメントも必要に応じて更新する。

## 11.4 不明点への対応

本ドキュメントに記載されていない情報を推測で確定しないこと。

本ドキュメントの内容は2026-12-20時点の実DBと一致することを確認している（その後のマイグレーションによる変更は「1.2.1」参照）。それ以降に変更がありうるため、特に以下は実装前に実際のSupabase設定を確認する。

- 未記載のカラム
- インデックス
- トリガー
- 関数
- RLSポリシーの実際の設定
- 外部キー制約の詳細
- DELETEやUPDATEの許可範囲

不明な点が実装に影響する場合は、ユーザーに確認してから変更する。

---

# 12. 関連ドキュメント

| ファイル | 役割 |
|---|---|
| README.md | プロジェクト概要・環境構築 |
| REQUIREMENTS.md | 機能要件 |
| DESIGN.md | 画面・UI設計 |
| ARCHITECTURE.md | 技術構成・システム設計 |
| DATABASE.md | DB構造・リレーション |
| TASKS.md | 実装状況・残タスク |