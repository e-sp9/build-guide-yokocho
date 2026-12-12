/** 定期リンクチェックの結果から、Issue をどう扱うかを決める（ワークフローとテストで共用）。 */

export type LinkStatus = "ok" | "moved" | "broken" | "blocked" | "error";

export type LinkSummary = {
  /** 対応が必要（リンク切れ・エラー・移動） */
  problems: number;
  /** ボット対策・レート制限（401/403/429 など）で確認できなかった。人が目視で確認するまで「問題なし」とは言えない */
  blocked: number;
  total: number;
};

export type IssueAction =
  /** 新しい Issue を作る */
  | "create"
  /** 既存の Issue の本文を更新する */
  | "update"
  /** 要目視確認だけが残っている: 既存 Issue は閉じずに更新する（新規作成はしない） */
  | "keep"
  /** すべて正常: 既存 Issue を閉じる */
  | "close"
  /** 何もしない */
  | "none";

export function summarizeLinks(results: readonly { status: LinkStatus }[]): LinkSummary {
  return {
    problems: results.filter((r) => r.status === "broken" || r.status === "error" || r.status === "moved").length,
    blocked: results.filter((r) => r.status === "blocked").length,
    total: results.length,
  };
}

export function linkIssueAction(summary: LinkSummary, hasOpenIssue: boolean): IssueAction {
  if (summary.problems > 0) return hasOpenIssue ? "update" : "create";
  if (summary.blocked > 0) return hasOpenIssue ? "keep" : "none";
  return hasOpenIssue ? "close" : "none";
}
