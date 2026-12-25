/** j / k で送る節の向き。文字を打っているときや、別の画面を開いているときは 0 を返して何もしない。 */
type Key = Pick<KeyboardEvent, "key" | "isComposing" | "keyCode" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "target">;

export function sectionStep(e: Key, page: Pick<Document, "querySelector">): -1 | 0 | 1 {
  const step = e.key === "j" ? 1 : e.key === "k" ? -1 : 0;
  if (!step || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return 0;
  // 変換中のキーは、ブラウザによって isComposing か keyCode 229 のどちらかで届く。
  if (e.isComposing || e.keyCode === 229) return 0;
  const target = e.target as Element | null;
  if (target?.closest?.("input:not([type=checkbox]), textarea, select, [contenteditable]:not([contenteditable=false])")) return 0;
  return page.querySelector("dialog[open]") ? 0 : step;
}
