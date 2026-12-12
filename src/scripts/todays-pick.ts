/**
 * Today's Pick: ビルド日と閲覧日（日本時間）がずれていたら、閲覧日の抽選結果に差し替える。
 */
import { PICK_COUNT, pickIndices } from "../lib/daily-pick";
import { todayInJst } from "../lib/dates";
import { renderPickCard } from "../lib/render-pick";
import type { PickContext } from "../lib/render-pick";
import { loadGuideData } from "./data-loader";

type PickConfig = {
  lang: PickContext["lang"];
  labels: PickContext["labels"];
  guideBase: string;
  date: string;
};

const section = document.querySelector<HTMLElement>("[data-todays-pick]");
const grid = section?.querySelector<HTMLElement>("[data-pick-grid]");
const configEl = section?.querySelector<HTMLScriptElement>("[data-pick-config]");
const dataSrc = document.querySelector<HTMLScriptElement>("[data-browser-config]");

if (section && grid && configEl) {
  const config = JSON.parse(configEl.textContent || "{}") as PickConfig;
  const today = todayInJst();
  if (today !== config.date && dataSrc) {
    const src = (JSON.parse(dataSrc.textContent || "{}") as { dataSrc?: string }).dataSrc;
    if (src) {
      loadGuideData(src)
        .then((payload) => {
          const tagsByKey = new Map(payload.tags.map((t) => [t.key, t]));
          const ctx: PickContext = {
            lang: config.lang,
            labels: config.labels,
            tagsByKey,
            detailHref: (id) => `${config.guideBase}${id}/`,
          };
          grid.innerHTML = pickIndices(today, payload.guides.length, PICK_COUNT)
            .map((i, slot) => renderPickCard(payload.guides[i], slot, ctx))
            .join("");
        })
        .catch(() => {
          /* サーバー描画の内容をそのまま使う */
        });
    }
  }
}
