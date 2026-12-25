import { describe, expect, it } from "vitest";
import { typingHistory, type HistoryWrite } from "../../src/scripts/typing-history";

/** 履歴の代わり。failures 回目までの更新は、Safari の回数制限のように例外になる。 */
function browser(failures = 0) {
  const entries = ["/"];
  const calls: HistoryWrite[] = [];
  const write = (url: string) => (how: HistoryWrite) => {
    calls.push(how);
    if (calls.length <= failures) return false;
    if (how === "push") entries.push(url);
    else entries[entries.length - 1] = url;
    return true;
  };
  return { entries, calls, write };
}

describe("検索語の履歴", () => {
  it("一続きの入力は 1 件にまとめ、途切れたら新しく積む", () => {
    const { entries, calls, write } = browser();
    const typing = typingHistory();
    for (const q of ["c", "co", "cor"]) typing.save(write(`/?q=${q}`));
    expect(calls).toEqual(["push", "replace", "replace"]);
    typing.end();
    typing.save(write("/?q=corne"));
    expect(entries).toEqual(["/", "/?q=cor", "/?q=corne"]);
  });

  it("最初の pushState が失敗したら、成功するまで次の入力で積み直し、入力前の履歴を残す", () => {
    const { entries, calls, write } = browser(2);
    const typing = typingHistory();
    for (const q of ["c", "co", "cor", "corn"]) typing.save(write(`/?q=${q}`));
    expect(calls).toEqual(["push", "push", "push", "replace"]);
    expect(entries).toEqual(["/", "/?q=corn"]);
  });

  it("積んだあとの replaceState が失敗しても、もう 1 件は積まない", () => {
    const { calls } = browser();
    const typing = typingHistory();
    typing.save((how) => (calls.push(how), true));
    typing.save((how) => (calls.push(how), false));
    typing.save((how) => (calls.push(how), true));
    expect(calls).toEqual(["push", "replace", "replace"]);
  });
});
