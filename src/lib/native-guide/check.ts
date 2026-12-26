/**
 * サイト内ガイド 1 つの検査。ファイルの中身だけを受け取り、読み書きはしない。
 *
 * guide.yaml と本文それぞれの誤り（yaml.ts・expand.ts）に、ファイルをまたぐ食い違いを足して返す。
 * 本文に手で書いた数は guide.yaml と、日本語の段落・表・手順は英語の同じ場所と照らし合わせる。
 */
import type { Locale } from "../../i18n/ui";
import { extractKeyCount } from "../key-count";
import { checkText, textFacts, type TextFacts } from "./check-text";
import { expandGuide, parseGuideMdx, type Outline } from "./expand";
import { TABLES } from "./facts";
import { sha256, webpSize } from "./image";
import { nearest, type Finding, type GuideIssue } from "./issue";
import { inline, linedText, lineAt, textOf, walk, type MdNode } from "./mdast";
import { altOf, compareBodies } from "./parity";
import { totalOf, UNVERIFIED, type NativeGuide } from "./schema";
import { parseGuideYaml, type ParsedYaml } from "./yaml";

export const GUIDE_FILES = ["guide.yaml", "ja.mdx", "en.mdx"] as const;
export type GuideFiles = {
  id: string;
  /** guide.yaml・ja.mdx・en.mdx の中身。ないファイルは入れない。 */
  texts: Partial<Record<(typeof GUIDE_FILES)[number], string>>;
  /** images/ にあるファイル。 */
  images: ReadonlyMap<string, Uint8Array>;
  /** それ以外に見つかったファイルの相対パス。 */
  others?: readonly string[];
  /** 一覧用の登録（src/content/guides/<id>.json）を読んだまま渡す。説明のキー数を照合する。 */
  listing?: unknown;
};

const IMAGE_BYTES = 200 * 1024;
const IMAGE_WIDTH = 2000;

export type Body = { lang: Locale; tree: MdNode; outline: Outline };

export function checkNativeGuide(files: GuideFiles): GuideIssue[] {
  const root = `src/content/native-guides/${files.id}`;
  const issues: GuideIssue[] = [];
  const report = (file: string) => (finding: Finding) => {
    issues.push({ level: "error", ...finding, file: `${root}/${file}` });
  };

  for (const name of GUIDE_FILES) {
    if (files.texts[name] === undefined) {
      report(name)({ code: "file/missing", line: 1, message: `${name} がありません`, fix: "pnpm guide:new --native で作られるひな形を参考に、ファイルを足します。" });
    }
  }
  for (const path of files.others ?? []) {
    report(path)({ code: "file/unexpected", line: 1, message: "ガイドのフォルダに置けないファイルです", expected: [...GUIDE_FILES, "images/*.webp"], actual: path, fix: "使わないファイルは消します。図は images/ に WebP で置きます。シンボリックリンクは使えないので、ファイルの実体を置きます。" });
  }

  const yaml = files.texts["guide.yaml"] === undefined ? undefined : parseGuideYaml(files.texts["guide.yaml"]);
  const guide = yaml?.data ?? null;
  yaml?.findings.forEach(report("guide.yaml"));
  const facts = guide ? textFacts(guide) : undefined;

  const bodies = (["ja", "en"] as const).flatMap((lang) => {
    const source = files.texts[`${lang}.mdx`];
    return source === undefined ? [] : readBody(source, lang, guide, facts, report(`${lang}.mdx`)) ?? [];
  });
  if (guide && yaml && facts) {
    checkFacts(guide, yaml, bodies, files, facts, report("guide.yaml"));
    checkImages(guide, yaml, files.images, report);
  }
  const [ja, en] = bodies;
  if (ja && en) compareBodies(ja, en).forEach(report("en.mdx"));

  // 日英で同じ文字列（型番など）の誤りは、同じ行から 2 回届く。
  const unique = new Map(issues.map((i) => [[i.file, i.line, i.code, i.message].join("\n"), i]));
  return [...unique.values()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

type Report = (finding: Finding) => void;

/** 本文 1 言語分。構文が壊れていて読めないときは undefined。 */
function readBody(source: string, lang: Locale, guide: NativeGuide | null, facts: TextFacts | undefined, report: Report): Body | undefined {
  if (/^---\r?\n/.test(source)) {
    report({ code: "mdx/frontmatter", line: 1, message: "本文の先頭に --- で囲んだ項目は書けません", fix: "題名や対象の版は guide.yaml に書き、--- から --- までを消します。" });
    return undefined;
  }
  let tree: MdNode;
  try {
    tree = parseGuideMdx(source);
  } catch (e) {
    const { reason, line, message } = e as { reason?: string; line?: number; message: string };
    report({
      code: "mdx/syntax", line: line ?? 1, message: `MDX として読めません: ${reason ?? message}`,
      fix: "部品は <Screws … /> のように閉じます。文字としての < と { は `…` で囲みます。",
    });
    return undefined;
  }
  const { outline, findings } = expandGuide(structuredClone(tree), guide, lang);
  findings.forEach(report);

  const anchors = new Set([...outline.sections.map((s) => s.id), ...outline.figures.map((f) => `figure-${f.id}`)]);
  let section: string | undefined;
  const check = (value: string, node: MdNode, row?: { header: string[]; cells: string[] }) => {
    const joints = outline.screws.filter((s) => s.section?.id === section).flatMap((s) => s.joints);
    const codes = [...walk(node)].filter((n) => n.type === "inlineCode").map((n) => n.value!);
    checkText(value, { lang, facts, joints, codes, figures: outline.figures.length, row }).forEach((f) => report({ ...f, line: lineAt(node) }));
  };
  const visit = (node: MdNode) => {
    if (node.type === "heading") section = outline.sections.find((s) => s.line === lineAt(node))?.id;
    if (node.type === "link") checkLink(node, anchors, report);
    if (node.type === "table") {
      const [header, ...rows] = node.children!.map((r) => r.children!.map(textOf));
      node.children!.forEach((row, i) => check(row.children!.map(textOf).join(" | "), row, i ? { header, cells: rows[i - 1] } : undefined));
    }
    if (node.type === "paragraph" || node.type === "heading") check(linedText(node), node);
    if (node.name === "Figure") check(altOf(node), { ...node, children: [] });
    node.children?.forEach(visit);
  };
  visit(tree);
  return { lang, tree, outline };
}

function checkLink(node: MdNode, anchors: Set<string>, report: Report) {
  const url = node.url ?? "";
  if (url.startsWith("#")) {
    let id = url.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // 「#100%」のように読み取れない % は、書かれたままの ID として扱う
    }
    if (!anchors.has(id)) {
      report({
        code: "link/anchor", line: lineAt(node), message: `リンク先の節 ${url} がありません`,
        actual: url, fix: `#${nearest(id, anchors)?.value ?? "…"} など、本文にある見出しの ID に直します。`,
      });
    }
  } else if (!/^(https:\/\/[^/\s]|\/(?!\/))/.test(url)) {
    report({ code: "link/url", line: lineAt(node), message: "リンクは https:// か、このサイトの / から始まるパスで書いてください", actual: url, fix: "ブラウザのアドレス欄から URL を写します。" });
  }
}

/** guide.yaml と、本文・一覧との食い違い。 */
function checkFacts(guide: NativeGuide, { lineOf }: ParsedYaml, bodies: Body[], files: GuideFiles, facts: TextFacts, report: Report) {
  if (guide.status === "draft") {
    report({
      code: "status/draft", line: lineOf(["status"]), message: "執筆中（draft）のガイドは公開できません", expected: "prototype / released", actual: "draft",
      fix: "ほかの指摘をすべて直してから、試作版なら prototype、正式版なら released にします。",
    });
  }
  const level = guide.status === "draft" ? "warning" : "error";
  guide.unverified.forEach((name, i) => report({
    code: "data/unverified", level, line: lineOf(["unverified", i]), message: `確かめていない項目が残っています: ${name}`,
    fix: "一次資料で確かめて値と source を書き、この行を消します。確かめられない間は draft のままにします。",
  }));
  const visit = (value: unknown, path: (string | number)[]) => {
    if (!value || typeof value !== "object") return;
    if ((value as { source?: unknown }).source === UNVERIFIED) {
      report({
        code: "data/unverified", level, line: lineOf([...path, "source"]), message: `${path.join(".")}: 一次資料で確かめていません`,
        expected: "bom: / pcb: / cad: / measured: / doc:", actual: UNVERIFIED, fix: "資料で値を確かめ、source に場所を書きます。",
      });
    }
    for (const lang of ["ja", "en"] as const) {
      const text = (value as Partial<Record<Locale, unknown>>)[lang];
      if (typeof text === "string") {
        const codes = inline(text).filter((n) => n.type === "inlineCode").map((n) => n.value!);
        checkText(text.replaceAll("`", ""), { lang, facts, codes }).forEach((f) => report({ ...f, line: lineOf([...path, lang]) }));
      }
    }
    for (const [key, child] of Object.entries(value)) visit(child, [...path, Array.isArray(value) ? Number(key) : key]);
  };
  visit(guide, []);

  // 項目の抜けと型の誤りは、一覧データの検査が知らせる。
  const { description, descriptionEn } = (files.listing ?? {}) as Record<string, unknown>;
  const listed = typeof description === "string" && typeof descriptionEn === "string" ? extractKeyCount({ description, descriptionEn }) : null;
  if (listed && listed !== totalOf(guide.keys)) {
    report({
      code: "listing/keys", line: lineOf(["keys"]), message: `キー数が src/content/guides/${files.id}.json の説明と違います`,
      expected: totalOf(guide.keys), actual: listed, fix: "基板のキー数を確かめ、間違っている方を直します。",
    });
  }
  if (!bodies.length) return;

  const sections = new Set(bodies.flatMap((b) => b.outline.sections.map((s) => s.id)));
  for (const [role, id] of Object.entries(guide.sections)) {
    if (!sections.has(id)) {
      report({
        code: "section/unknown", line: lineOf(["sections", role]), message: `目次の近道 ${role} に指定した節 ${id} が本文にありません`,
        actual: id, fix: `${nearest(id, sections)?.value ?? "…"} など、見出しに付けた ID を書きます。`,
      });
    }
  }
  const chapters = new Set(bodies.flatMap((b) => b.outline.sections.filter((s) => s.depth === 2).map((s) => s.id)));
  const extra = new Set(guide.routes.flatMap((r) => r.include));
  for (const [i, route] of guide.routes.entries()) {
    for (const id of [route.start, ...route.include]) {
      if (!chapters.has(id) || (extra.has(id) && !route.include.includes(id))) {
        report({
          code: "route/chapter", line: lineOf(["routes", i]), message: `${route.id} では章 ${id} を開けません`,
          actual: id, fix: "## で始まる章の ID を指定し、開始する章が前工程なら include に加えます。",
        });
      }
    }
  }
  const figures = new Set(bodies.flatMap((b) => b.outline.figures.map((f) => f.id)));
  for (const id of Object.keys(guide.figures)) {
    if (!figures.has(id)) {
      report({ code: "figure/unused", line: lineOf(["figures", id]), message: `図 ${id} が本文で使われていません`, fix: `<Figure id="${id}" alt="…">説明</Figure> を本文に置くか、登録と画像を消します。` });
    }
  }
  const tables = new Set(bodies.flatMap((b) => b.outline.tables.map((t) => t.of)));
  for (const of of TABLES) {
    const empty = of === "recount" || (of === "screws" ? !Object.keys(guide.screws).length : !guide[of].length);
    if (!empty && !tables.has(of)) {
      report({ code: "table/unused", level: "warning", line: lineOf([of]), message: `${of} の表が本文にありません`, fix: `<FactsTable of="${of}" /> を本文に置きます。` });
    }
  }
  guide.joints.forEach((joint, i) => {
    const uses = bodies.map((b) => b.outline.screws.filter((s) => !s.trial && s.joints.includes(joint.id)));
    if (uses.every((u) => !u.length)) {
      report({
        code: "joint/not-in-steps", line: lineOf(["joints", i]), message: `締結箇所 ${joint.id} を締める手順が本文にありません`,
        fix: `このネジを締める節に <Screws joint="${joint.id}" /> を置きます。`,
      });
    }
    for (const use of uses) {
      const at = [...new Set(use.map((u) => u.section?.id))];
      if (at.length > 1) {
        report({
          code: "joint/ambiguous", line: lineOf(["joints", i]), message: `締結箇所 ${joint.id} の <Screws> が ${at.length} つの節にあり、締める節が決まりません`,
          expected: "1 つの節", actual: at, fix: "本締めする節だけを残し、仮合わせや試し組みの <Screws> には trial を付けます。",
        });
        break;
      }
    }
  });
}

function checkImages(guide: NativeGuide, { lineOf }: ParsedYaml, images: GuideFiles["images"], reportIn: (file: string) => Report) {
  const report = reportIn("guide.yaml");
  const used = new Set<string>();
  for (const [id, figure] of Object.entries(guide.figures)) {
    used.add(figure.file);
    const data = images.get(figure.file);
    const line = (field: string) => lineOf(["figures", id, field]);
    if (!data) {
      report({
        code: "image/missing", line: line("file"), message: `図 ${id} の画像 images/${figure.file} がありません`, actual: figure.file,
        fix: images.size ? `${nearest(figure.file, images.keys())!.value} などの書き間違いを直すか、画像を置きます。` : "images/ に画像を置きます。",
      });
      continue;
    }
    const size = webpSize(data);
    if (!size) continue; // WebP でないことは、下のファイルごとの検査が知らせる
    const hash = sha256(data);
    if (size.width !== figure.width || size.height !== figure.height || hash !== figure.sha256) {
      report({
        code: "image/changed", line: line("file"), message: `図 ${id} の画像が、guide.yaml に登録したときから変わっています`,
        expected: { width: figure.width, height: figure.height, sha256: figure.sha256 }, actual: { ...size, sha256: hash },
        fix: figure.spots || figure.focus ? "図を開いて focus と spots の座標をすべて確かめ直してから、width・height・sha256 を実際の値に直します。直すまで座標は使われません。"
          : "差し替えが正しければ、width・height・sha256 を実際の値に直します。",
      });
    }
  }
  for (const [name, data] of images) {
    const file = reportIn(`images/${name}`);
    const size = webpSize(data);
    if (!name.endsWith(".webp") || !size) {
      file({ code: "image/format", line: 1, message: "図は WebP だけを置けます", expected: "WebP", actual: name, fix: "cwebp などで WebP に変換し、元の画像を消します。" });
      continue;
    }
    if (data.byteLength > IMAGE_BYTES) {
      file({ code: "image/heavy", line: 1, message: "画像が 200 KB を超えています", expected: `${IMAGE_BYTES} バイト以下`, actual: `${data.byteLength} バイト`, fix: "幅を縮めるか、画質を下げて書き出し直します。" });
    }
    if (size.width > IMAGE_WIDTH) {
      file({ code: "image/wide", line: 1, message: `画像の幅が ${IMAGE_WIDTH} px を超えています`, expected: `${IMAGE_WIDTH} px 以下`, actual: `${size.width} px`, fix: "幅を縮めて書き出し直します。" });
    }
    if (!used.has(name)) {
      file({ code: "image/unused", line: 1, message: "guide.yaml の figures に登録されていない画像です", actual: name, fix: "figures に登録して本文で使うか、ファイルを消します。" });
    }
  }
}
