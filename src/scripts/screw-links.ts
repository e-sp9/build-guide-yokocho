/** 早見表・表の行・本文の工程を、同じネジと締結箇所でつなぐ。 */
import type { OpenFigure } from "./figure-viewer";

type Mark = { screw: string; joints: string[] };
const markOf = ({ dataset }: HTMLElement): Mark => ({ screw: dataset.screw!, joints: dataset.joint?.split(" ") ?? [] });

/** 締結箇所まで分かる者どうしは箇所で、片方が早見表や長さの行なら長さでつなぐ。 */
export const related = (a: Mark, b: Mark) =>
  a.screw === b.screw && (!a.joints.length || !b.joints.length || a.joints.some((id) => b.joints.includes(id)));

export function setupScrews(root: HTMLElement, openFigure: OpenFigure) {
  const marks = [...root.querySelectorAll<HTMLElement>("[data-screw]")];
  let pinned: HTMLElement | null = null;
  const show = (source: HTMLElement | null) => {
    const active = source && markOf(source);
    for (const el of marks) el.toggleAttribute("data-hot", !!active && related(active, markOf(el)));
  };
  const markFrom = (e: Event) => (e.target as Element).closest<HTMLElement>("[data-screw]");

  root.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") show(markFrom(e) ?? pinned); });
  root.addEventListener("pointerleave", () => show(pinned));
  root.addEventListener("focusin", (e) => show(markFrom(e) ?? pinned));
  // 押したネジは、離れた節へ移っても見分けられるように残す。もう一度押すか、ほかを押すと消える。
  root.addEventListener("click", (e) => {
    if ((e.target as Element).closest("dialog")) return;
    const mark = markFrom(e);
    const spot = (e.target as Element).closest<HTMLAnchorElement>("a[data-spot]");
    pinned = mark === pinned && !spot ? null : mark;
    show(pinned);
    if (!spot || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const [number, x, y] = spot.dataset.spot!.split(" ").map(Number);
    openFigure(number - 1, { x, y, label: spot.textContent! });
  });
}
