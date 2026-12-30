import Link from "next/link";
import { createIndexedMetadata } from "@/lib/site";

export const metadata = createIndexedMetadata({
  title: "Echo（エコー） | 気持ちを匿名で話せる場所",
  description:
    "Echo（エコー）は、誰にも言えない気持ちを匿名で話せる場所です。日常の悩みや感情を投稿し、ほかの人とチャットや共感でつながれます。",
  path: "/about",
});

// （JSX では改行が空白になることがあるため、1段落を1行で書いている）
export default function AboutPage() {
  return (
    <article className="legal-doc">
      <h1>Echo（エコー）</h1>
      <p>誰にも言えない気持ちを、匿名で話せる場所です。日常の悩みや感情を投稿し、ほかの人とチャットや共感でつながれます。</p>

      <h2>できること</h2>
      <ul>
        <li>気持ちを投稿する</li>
        <li>投稿ごとのチャットで話す</li>
        <li>共感を伝える</li>
        <li>タグで近い悩みを探す</li>
        <li>気になるチャットを保存する</li>
      </ul>

      <h2>はじめる前に</h2>
      <ul>
        <li>本名の登録は不要です。</li>
        <li>投稿、チャット、プロフィールは、<strong>ログインしていない人も含め、誰でも見られます。</strong>名前や連絡先、学校名、勤務先など、個人が分かる情報は書かないでください。</li>
        <li>登録できるのは満16歳以上の方です。未成年の方は、保護者の同意が必要です。</li>
        <li>登録やログインをせずに、閲覧だけすることもできます。</li>
      </ul>

      <h2>つらいとき</h2>
      <p>Echoは、医療や専門家への相談に代わるものではありません。危険が迫っているときは、110番（警察）または119番（救急）に連絡してください。</p>
      <p>相談できる窓口は、<Link href="/terms#article-3">利用規約の第3条</Link>に掲載しています。ほかの窓口は、<a href="https://www.mhlw.go.jp/mamorouyokokoro/soudan/tel/">厚生労働省の相談窓口のページ</a>で確認できます。</p>

      <h2>利用する</h2>
      <ul>
        <li><Link href="/register">新規登録</Link></li>
        <li><Link href="/login">ログイン</Link>（登録せずに見るときは、この画面で「ログインせずに進む」を選んでください）</li>
      </ul>

      <h2>規約と運営</h2>
      <ul>
        <li><Link href="/terms">利用規約</Link></li>
        <li><Link href="/privacy">プライバシーポリシー</Link></li>
        <li>運営：CoreEase</li>
        <li>お問い合わせ：<a href="mailto:info@coreease.jp">info@coreease.jp</a></li>
      </ul>
    </article>
  );
}
