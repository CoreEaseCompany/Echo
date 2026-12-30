// 利用規約・プライバシーポリシーの版（制定日または改定日。YYYY-MM-DD）
// ページの制定日の表示と、登録時の同意の記録で共有する。文面を変えたら必ず更新する。
export const TERMS_VERSION = "2026-12-30";
export const PRIVACY_VERSION = "2026-12-30";
// 外国の事業者への個人データの提供について、登録画面で示す説明と同意文の版
export const OVERSEAS_TRANSFER_VERSION = "2026-12-30";

// プライバシーポリシーの「外国の事業者への個人データの提供と同意」の見出しの id
export const OVERSEAS_TRANSFER_ANCHOR = "overseas-transfer";

// "2026-12-30" → "2026年12月30日"
export function formatLegalDate(version: string): string {
  const [year, month, day] = version.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

// signUp の options.data に入れる同意の記録（auth.users の user_metadata に保存される）
export function createConsentMetadata() {
  return {
    terms_version: TERMS_VERSION,
    privacy_version: PRIVACY_VERSION,
    overseas_transfer_version: OVERSEAS_TRANSFER_VERSION,
    consented_at: new Date().toISOString(),
  };
}
