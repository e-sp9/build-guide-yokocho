/** 工程ごとの「組立済み」。ハードウェアの版と節の ID で保存し、日本語版と英語版で共有する。 */
export function readDone(storage: Pick<Storage, "getItem">, key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export function setupProgress(root: HTMLElement, links: HTMLAnchorElement[]) {
  const key = `${root.dataset.key}:done`;
  const boxes = [...root.querySelectorAll<HTMLInputElement>(".done input")];
  const phases = root.querySelectorAll<HTMLAnchorElement>(".phase-link");
  const label = root.querySelector(".done")?.textContent;
  let done = new Set<string>();
  /** 保存できない間は、読み直すと付けたばかりの記録が消えるので、画面の内容を正とする。 */
  let saved = true;

  function render() {
    for (const box of boxes) {
      box.checked = done.has(box.value);
      document.getElementById(box.value)?.toggleAttribute("data-done", box.checked);
      links.find((a) => a.hash === `#${box.value}`)?.toggleAttribute("data-done", box.checked);
    }
    for (const phase of phases) {
      const steps = boxes.filter((b) => `#${b.name}` === phase.hash);
      const finished = steps.filter((b) => b.checked).length;
      phase.style.setProperty("--done", `${(finished / steps.length) * 100}%`);
      phase.title = finished ? `${label} ${finished}/${steps.length}` : "";
    }
  }
  function load() {
    try { done = readDone(localStorage, key); } catch { /* ストレージが使えなくても、開いている間は記録できる。 */ }
    render();
  }
  root.addEventListener("change", (e) => {
    const box = e.target;
    if (!(box instanceof HTMLInputElement) || !boxes.includes(box)) return;
    // 別のタブで付けた記録を、古い内容で上書きしない。
    if (saved) try { done = readDone(localStorage, key); } catch { /* noop */ }
    if (box.checked) done.add(box.value);
    else done.delete(box.value);
    try {
      localStorage.setItem(key, JSON.stringify([...done]));
      saved = true;
    } catch { saved = false; }
    render();
  });
  window.addEventListener("storage", (e) => { if (e.key === key || e.key === null) load(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) load(); });
  load();
}
