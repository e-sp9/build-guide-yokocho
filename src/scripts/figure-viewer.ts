/** 図の拡大表示。原稿の図をタップするか、締結箇所の位置を指定して開く。 */
export type Spot = { x: number; y: number; label: string };
export type OpenFigure = (index: number, spot?: Spot) => void;

export function setupViewer(dialog: HTMLDialogElement, figures: HTMLButtonElement[]): OpenFigure {
  const viewport = dialog.querySelector<HTMLElement>(".viewport")!;
  const image = new Image();
  image.draggable = false;
  dialog.addEventListener("close", () => image.remove());
  const counter = dialog.querySelector(".counter span")!;
  const caption = dialog.querySelector("p")!;
  const scales = dialog.querySelectorAll<HTMLButtonElement>("[data-zoom]");
  const arrows = dialog.querySelectorAll<HTMLButtonElement>("[data-dir]");
  let index = 0;
  let scale = 0;
  let fullWidth = 0;

  function resize(value: number, x = .5, y = .5) {
    scale = value;
    image.style.width = value ? `${fullWidth * value}px` : "";
    dialog.classList.toggle("zoomed", !!scale);
    for (const b of scales) b.setAttribute("aria-pressed", String(Number(b.dataset.zoom) === scale));
    viewport.scrollLeft = image.clientWidth * x - viewport.clientWidth / 2;
    viewport.scrollTop = image.clientHeight * y - viewport.clientHeight / 2;
  }

  /** spot があれば、確認済みの位置を中心に 200% で開く。 */
  function show(i: number, spot?: Spot) {
    const source = figures[i].querySelector("img")!;
    index = i;
    image.alt = source.alt;
    fullWidth = Number(source.getAttribute("width"));
    image.width = fullWidth;
    image.height = Number(source.getAttribute("height"));
    image.src = source.currentSrc || source.src;
    counter.textContent = `${String(i + 1).padStart(2, "0")} / ${figures.length}`;
    const description = figures[i].nextElementSibling?.textContent ?? source.alt;
    caption.textContent = spot ? `${spot.label} / ${description}` : description;
    arrows[0].disabled = i === 0;
    arrows[1].disabled = i === figures.length - 1;
    if (!dialog.open) {
      viewport.append(image);
      dialog.showModal();
    }
    if (spot) resize(2, spot.x, spot.y);
    else resize(0);
  }

  figures.forEach((button, i) => button.addEventListener("click", () => show(i)));
  for (const b of arrows) b.addEventListener("click", () => show(index + Number(b.dataset.dir)));
  for (const b of scales) b.addEventListener("click", () => {
    const x = image.clientWidth > viewport.clientWidth ? (viewport.scrollLeft + viewport.clientWidth / 2) / image.clientWidth : .5;
    const y = image.clientHeight > viewport.clientHeight ? (viewport.scrollTop + viewport.clientHeight / 2) / image.clientHeight : .5;
    resize(Number(b.dataset.zoom), x, y);
  });
  dialog.querySelector(".close")!.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target === viewport) dialog.close();
  });

  // タッチではブラウザのスクロールを使い、マウスでも図をつかんで動かせるようにする。
  let drag: { x: number; y: number; left: number; top: number } | null;
  let moved = false;
  image.addEventListener("pointerdown", (e) => {
    moved = false;
    if (scale && e.pointerType === "mouse" && e.button === 0) {
      image.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    }
  });
  image.addEventListener("pointermove", (e) => {
    if (!drag) return;
    moved ||= Math.hypot(drag.x - e.clientX, drag.y - e.clientY) > 4;
    viewport.scrollLeft = drag.left + drag.x - e.clientX;
    viewport.scrollTop = drag.top + drag.y - e.clientY;
  });
  image.addEventListener("lostpointercapture", () => { drag = null; });
  image.addEventListener("click", (e) => {
    if (!moved) resize(scale ? 0 : 1, e.offsetX / image.clientWidth, e.offsetY / image.clientHeight);
  });
  return show;
}
