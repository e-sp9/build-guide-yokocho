import { describe, expect, it } from "vitest";
import { linkIssueAction, summarizeLinks } from "../../scripts/lib/link-report";
import type { LinkStatus } from "../../scripts/lib/link-report";

const results = (...statuses: LinkStatus[]) => statuses.map((status) => ({ status }));

describe("定期リンクチェックの Issue の扱い", () => {
  it("要対応（リンク切れ・エラー・移動）と要目視確認（blocked）を分けて数える", () => {
    expect(summarizeLinks(results("ok", "broken", "error", "moved", "blocked", "blocked"))).toEqual({
      problems: 3,
      blocked: 2,
      total: 6,
    });
  });

  it("要対応があれば作成・更新する", () => {
    expect(linkIssueAction({ problems: 1, blocked: 0, total: 10 }, false)).toBe("create");
    expect(linkIssueAction({ problems: 1, blocked: 3, total: 10 }, true)).toBe("update");
  });

  it("要目視確認（429 など）だけが残っているときは既存の Issue を閉じない", () => {
    expect(linkIssueAction({ problems: 0, blocked: 2, total: 10 }, true)).toBe("keep");
    expect(linkIssueAction({ problems: 0, blocked: 2, total: 10 }, false)).toBe("none");
  });

  it("すべて正常なら既存の Issue を閉じる", () => {
    expect(linkIssueAction({ problems: 0, blocked: 0, total: 10 }, true)).toBe("close");
    expect(linkIssueAction({ problems: 0, blocked: 0, total: 10 }, false)).toBe("none");
  });
});
