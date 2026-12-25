export type HistoryWrite = "push" | "replace";

/**
 * 一続きの入力を、履歴 1 件にまとめる。最初の反映だけを積み（push）、続きは置き換える（replace）ので、
 * 「戻る」で入力前の状態に戻れる。積むのに失敗したときは、次の反映でもう一度積む。置き換えてしまうと、
 * 入力前の履歴が検索語で上書きされる。
 */
export function typingHistory() {
  let pushed = false;
  return {
    /** write は、履歴に書けたら true を返す。 */
    save(write: (how: HistoryWrite) => boolean) {
      if (write(pushed ? "replace" : "push")) pushed = true;
    },
    /** 絞り込みや履歴の移動など、別の操作で入力が途切れた。 */
    end() {
      pushed = false;
    },
  };
}
