# チャット保存機能 実装方針

> 既存の `docs/plans/features/*.md` と同様に `[確認済]` `[提案]` `[未確定]` タグを使用。実装は別会話で行う。

## 1. 機能の概要

- チャット画面（`/post/[id]`）に「保存する」ボタンを追加し、ログインユーザーがチャットルームを保存・保存解除できるようにする。
- 新しい画面「保存したチャット」（`/saved`）を追加し、画面上部に「保存したチャット」の見出し、その下に保存したチャットを1列で並べる。
- 保存の単位は **チャットルーム（＝投稿）単位**（ユーザー確認済み）。メッセージ単位・履歴のスナップショットは保存しない。保存一覧からはそのチャットの最新の状態へ遷移する。
- 保存した画面への導線は **ヘッダーのナビゲーション**（ログイン時のみ）に追加する（ユーザー確認済み）。
- 現状 [確認済]:
  - チャット画面は `app/post/[id]/page.tsx`（client component、`useEffect` + ブラウザ用 Supabase クライアント）。投稿1件＝チャットルーム1つで、メッセージは `comments` テーブル。
  - ヘッダーのナビは `components/Header.tsx`。ログイン時は「投稿する」「プロフィール」「ログアウト」。
  - `DATABASE.md` §10.3 に「投稿を保存する機能を追加する場合、専用テーブルを作成する（候補: bookmarks）」とあり、本機能はこれに該当する。

## 2. 実装方針

### 2.1 保存データの持ち方

| 案 | 内容 | 評価 |
|---|---|---|
| A（推奨） | 専用テーブル `saved_chats(user_id, post_id, created_at)` を追加し、複合主キーで重複防止 | `empathies` と同じ「ユーザー×投稿」の関係で、既存設計・RLSの書き方と揃う。投稿削除時は CASCADE で自動的に消える |
| B | `profiles` に `saved_post_ids bigint[]` を持たせる | テーブル追加は不要だが、外部キー・CASCADE が効かず、削除済み投稿のIDが残る。RLS 上も profiles 更新処理と混ざる。不採用 |
| C | ブラウザの localStorage に保存 | DB 変更不要だが、端末間で共有されずログアウト・別端末で消える。不採用 |

テーブル名は `saved_chats` を推奨 [提案]。UI 上の名称（保存したチャット）と一致させるため。`DATABASE.md` §10.3 の候補名 `bookmarks` は将来「投稿カードの保存」など別用途に使える余地を残す。名前を `bookmarks` に統一したい場合は名前だけ置き換えれば設計は同じ。

### 2.2 保存一覧の表示コンポーネント

| 案 | 内容 | 評価 |
|---|---|---|
| A（推奨） | 既存 `PostCard` を再利用し、1列のリストに並べる | 既存の見た目（ユーザー名・本文3行省略・タグ・`/post/[id]` へのリンク）をそのまま使える。新規コンポーネント不要 |
| B | 専用の `SavedChatItem` を新規作成 | 保存日時や解除ボタンを自由に置けるが、PostCard と見た目・責務が重複する |

推奨: **A**。`PostCard` は `post.user_id === userId` のときだけ編集・削除ボタンを出すため、保存一覧ではボタンを出さないよう `userId=""` を渡す（`ProfilePostList` が未ログイン時に `viewerId ?? ""` を渡しているのと同じ扱い）。`onDelete` は必須 props なので何もしない関数を渡す。

保存の解除は **チャット画面のボタンで行う**。保存一覧の各項目に「解除」ボタンを置くかは [未確定]（置く場合は PostCard の外側にボタンを並べる。PostCard 自体は変更しない）。

### 2.3 データ取得方式

既存アーキテクチャ（すべて client component からブラウザ用 Supabase クライアントで取得。Route Handler / Server Action なし）に合わせる。Server Component 化や API Route の新設はしない。

一覧は全件一括取得（ホーム `loadFeed` と同方式）とし、ページングは行わない [提案]。保存件数は投稿件数より少ない想定のため。件数が増えたら `ProfilePostList` と同じ `.range()` + IntersectionObserver 方式を後から足せる。

## 3. 具体的な設計・実装方法

### 3.1 チャット画面への保存ボタン（`app/post/[id]/page.tsx`）

- state 追加: `isSaved: boolean`、`savingChat: boolean`（二重クリック防止）。
- 初期取得（既存の `getData` 内、投稿取得の成功後に追加）:
  ```ts
  supabase
    .from("saved_chats")
    .select("post_id")
    .eq("user_id", user.id)
    .eq("post_id", id)
    .maybeSingle();
  ```
  失敗時は `console.error` のみとし、未保存として表示する（チャット自体の表示は止めない。アイコン取得失敗時の扱いと同じ方針）。
- トグル処理 `handleSaveChat`（`handleEmpathy` と同じ構造）:
  - 未保存 → `insert({ user_id: userId, post_id: post.id })`。エラーコード `23505`（一意制約違反＝別タブなどで保存済み）は成功とみなして `isSaved=true` にする。
  - 保存済み → `delete().eq("user_id", userId).eq("post_id", post.id)`。
  - その他の失敗は既存の `setErrorMessage` で「保存できませんでした。」「保存を解除できませんでした。」を表示。
- ボタン配置: ヘッダー内の `.chat-room__empathy`（共感数・共感ボタンの行）に並べ、既存の `.chat-room__button` クラスを使う。ラベルは「保存する」／「保存を解除」[提案。文言は未確定]。`savingChat` 中は `disabled`。
- 未ログイン時はそもそもチャット画面がログイン案内になる（既存処理）ため、ボタンは表示されない。

### 3.2 保存したチャット画面（新規 `app/saved/page.tsx`、client component）

- 表示構成:
  ```
  <section className="saved-chats">
    <h1 className="saved-chats__title">保存したチャット</h1>
    <div className="saved-chats__list"> PostCard × n（1列） </div>
  </section>
  ```
- 状態: 読み込み中「読み込み中...」／未ログイン「保存したチャットを見るにはログインが必要です。」＋ログインへのリンク（チャット画面の未ログイン表示に倣う）／0件「保存したチャットはありません。」／取得失敗「保存したチャットを取得できませんでした。」。
- 取得手順:
  1. `supabase.auth.getUser()` でログインユーザーを取得。
  2. 保存一覧と投稿を外部キー経由で結合取得（保存した新しい順）:
     ```ts
     supabase
       .from("saved_chats")
       .select("created_at, posts(id, user_id, content, created_at)")
       .eq("user_id", user.id)
       .order("created_at", { ascending: false });
     ```
     `posts` は結合結果の形が単体／配列／null になり得る（`lib/tags.ts` の `JoinedTags` と同じ事情）ため、null を除外して `Post[]` に整える。
  3. 投稿者名: `profiles.select("user_id, username").in("user_id", userIds)`（ホーム `loadFeed` と同じ）。
  4. タグ: `post_tags.select("post_id, tags(id, name)").in("post_id", postIds)` → `normalizeTags` で投稿IDごとにまとめる（ホーム・`ProfilePostList` と同じ）。
  - 3・4 が失敗しても投稿は表示する（名前は「名前未設定」、タグなし）。既存 `loadFeed` の方針と同じ。
- 並び順は「保存した日時の新しい順」[提案。投稿日時順にするかは未確定]。
- 他人の保存データは RLS で取得できないため、`.eq("user_id", user.id)` は表示の意図を明確にするためのもの（セキュリティは RLS で担保）。

### 3.3 ヘッダーへの導線（`components/Header.tsx`）

- ログイン時のナビに `<Link href="/saved" className="header-nav-link">保存したチャット</Link>` を追加。位置は「プロフィール」の後、「ログアウト」の前 [提案]。
- スマホ幅でナビの項目が増えて折り返す可能性があるため、実装後に表示を確認する。

### 3.4 スタイル（`app/globals.css`、BEM・`saved-chats` 接頭辞）

- `.saved-chats`: 中央寄せ・最大幅（プロフィール画面 `.profile-card` 程度）・上下余白。
- `.saved-chats__title`: 画面上部の見出し。
- `.saved-chats__list`: `display: flex; flex-direction: column; gap: ...` で1列配置。
- 非ホームページのスクロールは `.app-main`（globals.css:77）が担うため、リスト専用のスクロールコンテナは作らない。
- `.post-card` は高さ固定・3行省略（ホームのグリッド用）。1列でも同じ寸法で並べる想定。幅を広げるかは実装時に見た目で判断する [未確定]。

### 3.5 型（`lib/types.ts`）

- 新しい共有型は不要の見込み（`Post` `Tag` `Profile` を流用）。結合取得の行の型はページ内のローカル型とする（ホームの `PostTagRow` と同じやり方）。

## 4. 変更・追加が想定されるファイル

| ファイル | 内容 |
|---|---|
| `app/saved/page.tsx`（新規） | 保存したチャット画面（取得・表示） |
| `app/post/[id]/page.tsx` | 保存状態の取得、保存／解除ボタンとトグル処理 |
| `components/Header.tsx` | 「保存したチャット」リンクを追加 |
| `app/globals.css` | `.saved-chats` 系スタイル追加 |
| `DATABASE.md` | `saved_chats` テーブル・RLS・ER図・§10.3 の更新（SQL 適用後） |
| `DESIGN.md` / `REQUIREMENTS.md` / `TASKS.md` | 画面・機能の追記（他の plan の慣例どおり実装後に更新するか [未確定]） |
| `components/PostCard.tsx` / `lib/types.ts` | 変更なし |

## 5. データベースへの変更

### 5.1 追加テーブル `saved_chats`

| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| user_id | uuid | PK / FK（auth.users.id, ON DELETE CASCADE） / NOT NULL | 保存したユーザー |
| post_id | bigint | PK / FK（posts.id, ON DELETE CASCADE） / NOT NULL | 保存したチャット（投稿） |
| created_at | timestamptz | NOT NULL / DEFAULT now() | 保存日時 |

- 主キー `(user_id, post_id)` で同じチャットの重複保存を防ぐ（`post_tags` と同じ複合主キー方式。`empathies` の UNIQUE は実DBで未確認のため、確実に効く主キーにする）。
- 投稿削除・アカウント削除で保存データも自動で消える。
- UPDATE は使わない（保存／解除は INSERT／DELETE のみ）。

### 5.2 RLS

| 操作 | 条件 |
|---|---|
| SELECT | `auth.uid() = user_id`（自分の保存のみ。他人が何を保存したかは見えない） |
| INSERT | `auth.uid() = user_id` |
| UPDATE | なし（ポリシーなし＝不可） |
| DELETE | `auth.uid() = user_id` |

- 他テーブルと違い SELECT を本人限定にする点に注意（保存は個人的な情報のため）。
- 保存対象の投稿の存在は外部キーで保証される。`posts` は認証済みユーザー全員が SELECT 可能なので、他人の投稿も保存できる（想定どおり）。

### 5.3 SQL

```sql
-- 保存したチャット（ユーザー×投稿）
create table saved_chats (
  user_id uuid not null references auth.users(id) on delete cascade,
  post_id bigint not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

alter table saved_chats enable row level security;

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

- インデックス: 一覧取得は主キー `(user_id, post_id)` の先頭列 `user_id` で絞り込めるため、追加インデックスは不要 [提案]。投稿削除時の CASCADE で `post_id` 単独の検索が発生するが、現状のデータ量では不要。DATABASE.md §8 の方針どおり、必要になってから検討する。
- Realtime は使わない（自分の保存状態の変化を他画面へ即時反映する要件はない）。

## 6. 処理フロー

### 6.1 保存
1. チャット画面を開く → 既存の投稿・タグ・メッセージ取得に加えて、`saved_chats` から自分の保存状態を取得。
2. 「保存する」を押す → `saved_chats` に INSERT（RLS で本人のみ）。
3. 成功（または 23505）→ ボタンを「保存を解除」に切り替え。失敗 → エラーメッセージ表示。

### 6.2 保存解除
1. 「保存を解除」を押す → `saved_chats` から自分の該当行を DELETE。
2. 成功 → ボタンを「保存する」に戻す。失敗 → エラーメッセージ表示。

### 6.3 保存したチャットの確認
1. ヘッダーの「保存したチャット」→ `/saved`。
2. ログインユーザー取得 → 未ログインならログイン案内。
3. `saved_chats` と `posts` を結合取得（保存日時の新しい順）→ 投稿者名・タグを取得。
4. 「保存したチャット」見出しの下に `PostCard` を1列で表示。本文クリックで `/post/[id]`（チャット）へ遷移。

## 7. 実装後の確認・テスト項目

（テストツール未導入のため手動確認。`npm run lint` / `npm run build` が通ること）

機能
- チャット画面で「保存する」→「保存を解除」に切り替わり、再読み込み後も状態が保持される。
- 保存を解除するとボタンが戻り、保存一覧から消える。
- ボタンを連打しても二重登録・エラーにならない。
- 保存一覧に見出し「保存したチャット」と、保存したチャットが1列・保存した新しい順で表示される。
- 一覧のカードから `/post/[id]` に遷移できる。ユーザー名から `/profile/[userId]` に遷移できる。タグが表示される。
- 自分の投稿を保存しても、一覧に編集・削除ボタンが出ない。
- 0件時・未ログイン時・取得失敗時のメッセージが表示される。
- 保存したチャットの投稿が削除されると一覧から消える（CASCADE）。
- ヘッダーの「保存したチャット」がログイン時のみ表示される。PC・スマホ幅でナビの表示が崩れない。
- 既存のチャット機能（送信・削除・共感・メディア・Realtime）に影響がない。

RLS（Supabase 上で確認。DATABASE.md §9.4 に追記）
- 他人の `user_id` を指定して `saved_chats` に INSERT できない。
- 他人の保存を SELECT・DELETE できない。
- 同じチャットを2回保存できない（主キー違反）。
- 未ログインでは `saved_chats` を操作できない。

## 8. 実装時の注意点

- AGENTS.md のとおり、このプロジェクトの Next.js は既知のものと異なる。新規ページ `app/saved/page.tsx` を追加する前に `node_modules/next/dist/docs/` の App Router のルーティング・client component のガイドを確認する（本調査では未読）。
- SQL を Supabase に適用してから画面を実装する。適用前に `saved_chats` を参照すると取得エラーになる。
- 結合取得 `posts(...)` の戻り値は単体／配列／null になり得るため、型アサーションと null 除外を行う（既存の `JoinedTags` の扱いに倣う）。
- 保存状態の取得失敗でチャット画面全体を止めない。
- Service Role Key は使わない。すべて authenticated ロールの RLS 経由で行う。
- スタイルは globals.css の BEM 方式に統一し、Tailwind ユーティリティを新たに多用しない。
- 範囲外（提案しない）: メッセージ単位の保存、保存時点の履歴スナップショット、保存一覧のページング・並び替え・検索、保存数の表示、ホーム投稿カードへの保存ボタン、既存のタグ取得処理の共通化、PostCard の改修。

## 9. 決定済み・未決定

- 決定（ユーザー確認済み）: 保存単位はチャットルーム（投稿）単位、導線はヘッダーに追加。
- 決定（推奨案）: 専用テーブル `saved_chats`（複合主キー・SELECT も本人限定）、`PostCard` 再利用、全件一括取得。
- 未決定: テーブル名（`saved_chats` か `bookmarks` か）、ボタン文言、保存一覧での「解除」ボタンの要否、並び順（保存日時順か投稿日時順か）、1列表示時のカード幅、ドキュメント（DESIGN / REQUIREMENTS / TASKS）を同時に更新するか。
