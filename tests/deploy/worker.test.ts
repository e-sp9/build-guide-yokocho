import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import http from "node:http";
import { relative, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_readConfig, unstable_startWorker } from "wrangler";
import { LONG_CACHE, MAX_HEADER_RULES } from "../../src/lib/asset-headers";

const root = resolve(import.meta.dirname, "../..");
const dist = (file: string) => readFileSync(resolve(root, "dist", file));
const assets = readdirSync(resolve(root, "dist/_astro"), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile()).map((entry) => relative(resolve(root, "dist/_astro"), resolve(entry.parentPath, entry.name)));

describe("ビルド後のデプロイ設定", () => {
  it("wrangler deploy が wrangler.jsonc を使い、Worker を含まない", () => {
    // useRedirectIfAvailable: wrangler deploy と同じく .wrangler/deploy/config.json があればそちらを読む
    const config = unstable_readConfig({}, { useRedirectIfAvailable: true });
    expect(relative(root, config.configPath!)).toBe("wrangler.jsonc");
    expect(config.main).toBeUndefined();
    expect(resolve(root, config.assets!.directory!)).toBe(resolve(root, "dist"));
    expect(config.assets!.not_found_handling).toBe("404-page");
  });

  it("wrangler deploy --dry-run が通る", { timeout: 60_000 }, () => {
    const output = execFileSync("pnpm", ["exec", "wrangler", "deploy", "--dry-run"], { cwd: root, encoding: "utf8" });
    expect(output).toContain("No bindings found.");
    expect(output).not.toContain("redirected");
  });

  it("_headers は実在するファイルを上限の範囲で 1 件ずつ指定し、CSS・JavaScript・フォントを漏らさない", () => {
    const rules = dist("_headers").toString().match(/^\S.*$/gm)!;
    const paths = assets.map((file) => `/_astro/${file}`);
    expect(rules.filter((rule) => !paths.includes(rule))).toEqual([]);
    expect(paths.filter((path) => /\.(css|js|woff2?)$/.test(path) && !rules.includes(path))).toEqual([]);
    // 画像を省くのは、枠を使い切ったときだけ
    expect(rules).toHaveLength(Math.min(paths.length, MAX_HEADER_RULES));
  });

  it("本文のリンクの下線を、Safari 26.1 以前が読めない一括指定にまとめない", () => {
    const css = assets.filter((file) => file.endsWith(".css")).map((file) => dist(`_astro/${file}`).toString()).join("");
    expect(css).toContain("text-decoration-thickness:1px");
    expect(css).not.toMatch(/[;{]text-decoration:[^;}]*\d/);
  });
});

describe("dist の OGP 画像", () => {
  const files = readdirSync(resolve(root, "dist"), { recursive: true, encoding: "utf8" }).sort();
  const ids = readdirSync(resolve(root, "src/content/guides")).map((file) => file.replace(/\.json$/, ""));
  const images = ["og.png", "en/og.png", ...ids.flatMap((id) => [`og/${id}.png`, `og/en/${id}.png`])].sort();
  /** ページ（dist 内のパス）に載せる画像。機種ごとのページのほかは、その言語のトップと同じ。 */
  const imageOf = (page: string) => {
    const [, en = "", id] = page.match(/^(en\/)?(?:(?:guides|share)\/([^/]+)\/)?/)!;
    return id ? `og/${en}${id}.png` : `${en}og.png`;
  };

  it("日英のトップと全機種の画像が 1 枚ずつあり、掲載していない機種の画像はない", () => {
    expect(files.filter((file) => file.endsWith(".png"))).toEqual(images);
    expect(Object.keys(JSON.parse(dist("og/manifest.json").toString())).sort()).toEqual(images.map((file) => `/${file}`).sort());
    for (const file of images) {
      const png = dist(file);
      expect([png.toString("latin1", 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual(["PNG", 1200, 630]);
    }
  });

  it("全ページの og:image と twitter:image が、そのページの画像と中身のハッシュを指す", () => {
    const urls = new Map(images.map((file) => [file, `https://yokocho.build/${file}?v=${createHash("sha256").update(dist(file)).digest("hex").slice(0, 10)}`]));
    const pages = files.filter((file) => file.endsWith(".html"));
    expect(pages.length).toBeGreaterThan(images.length);
    const wrong = pages.filter((page) => {
      const found = [...dist(page).toString().matchAll(/<meta (?:property="og:image"|name="twitter:image") content="([^"]+)"/g)].map((m) => m[1]);
      return found.join() !== [urls.get(imageOf(page)), urls.get(imageOf(page))].join();
    });
    expect(wrong).toEqual([]);
  });
});

describe("workerd での配信", () => {
  let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
  let port: string;

  beforeAll(async () => {
    worker = await unstable_startWorker({
      dev: { server: { hostname: "127.0.0.1", port: 0 }, inspector: false, persist: false, watch: false, logLevel: "error" },
    });
    port = (await worker.url).port;
  });
  afterAll(() => worker?.dispose());

  // fetch や new URL は送信前にパスを正規化するため、http.request でそのまま送る
  const request = (path: string, method = "GET") =>
    new Promise<{ status: number; location?: string; type?: string; cache?: string; body: Buffer }>((done, fail) => {
      http
        .request({ host: "127.0.0.1", port, path, method }, (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () =>
            done({
              status: res.statusCode!,
              location: res.headers.location,
              type: res.headers["content-type"],
              cache: res.headers["cache-control"],
              body: Buffer.concat(chunks),
            })
          );
        })
        .on("error", fail)
        .end();
    });

  // "/%c0" は 2026-12-23 に本番で scriptThrewException になったパス
  it.each([
    "/%c0",
    "/%",
    "/%zz",
    "/%E0%A4%A",
    "/%c0%ae%c0%ae/",
    "/guides/%ff",
    "/en/%80/",
    "/share/%E3%81",
    "/og/%C0.png",
    "/.%2e/%2e%2e/etc/passwd%",
    "//evil.example/",
    "//evil.example/%",
    "/%2F%2Fevil.example/",
    "/\\evil.example/",
  ])("不正な URL %s は 500 にならず 404 に行き着く", async (path) => {
    let res = await request(path);
    if (res.status === 307) {
      expect(res.location).toMatch(/^\/(?![/\\])/); // サイト外へは転送しない
      res = await request(res.location!);
    }
    expect(res.status).toBe(404);
    expect(res.body.equals(dist("404.html"))).toBe(true);
  });

  it.each(["HEAD", "POST", "PUT", "DELETE", "OPTIONS"])("不正な URL への %s も 500 にならない", async (method) => {
    expect((await request("/%c0", method)).status).toBe(method === "HEAD" ? 307 : 405);
  });

  it.each(["/no-such-page", "/en/no-such-page", "/guides/no-such-guide/", "/.env", "/wp-login.php", "/%2f%2eenv/%25"])(
    "存在しないパス %s は 404 ページを返す",
    async (path) => {
      let res = await request(path);
      if (res.status === 307) res = await request(res.location!);
      expect(res.status).toBe(404);
      expect(res.type).toContain("text/html");
      expect(res.body.equals(dist("404.html"))).toBe(true);
    }
  );

  it.each([
    ["/", "index.html", "text/html"],
    ["/en/", "en/index.html", "text/html"],
    ["/guides/", "guides/index.html", "text/html"],
    ["/guides/corne-classic/", "guides/corne-classic/index.html", "text/html"],
    ["/en/guides/corne-classic/", "en/guides/corne-classic/index.html", "text/html"],
    ["/share/corne-classic/", "share/corne-classic/index.html", "text/html"],
    ["/en/share/corne-classic/", "en/share/corne-classic/index.html", "text/html"],
    ["/guides/omnis/", "guides/omnis/index.html", "text/html"],
    ["/en/guides/omnis/", "en/guides/omnis/index.html", "text/html"],
    ["/og/omnis.png", "og/omnis.png", "image/png"],
    ["/og/en/omnis.png", "og/en/omnis.png", "image/png"],
    ["/og.png", "og.png", "image/png"],
    ["/en/og.png", "en/og.png", "image/png"],
    ["/og/corne-classic.png", "og/corne-classic.png", "image/png"],
    ["/favicon.svg", "favicon.svg", "image/svg+xml"],
    ["/robots.txt", "robots.txt", "text/plain"],
    ["/sitemap.xml", "sitemap.xml", "application/xml"],
    ["/feed.xml", "feed.xml", "application/xml"],
    ["/en/feed.xml", "en/feed.xml", "application/xml"],
    ["/data/guides-ja.json", "data/guides-ja.json", "application/json"],
  ])("%s はビルド結果をそのまま返す", async (path, file, type) => {
    const res = await request(path);
    expect(res.status).toBe(200);
    expect(res.type).toContain(type);
    expect(res.body.equals(dist(file))).toBe(true);
  });

  it.each([
    ["/", "og.png"],
    ["/en/", "en/og.png"],
    ["/guides/", "og.png"],
    ["/en/guides/", "en/og.png"],
    ["/guides/omnis/", "og/omnis.png"],
    ["/en/guides/omnis/", "og/en/omnis.png"],
    ["/share/corne-classic/", "og/corne-classic.png"],
    ["/en/share/corne-classic/", "og/en/corne-classic.png"],
  ])("%s の OGP は、中身に応じた ?v= の有無にかかわらず同じ画像を返す", async (page, file) => {
    const html = (await request(page)).body.toString();
    const urls = [...html.matchAll(/<meta (?:property="og:image"|name="twitter:image") content="([^"]+)"/g)].map((m) => m[1]);
    const version = createHash("sha256").update(dist(file)).digest("hex").slice(0, 10);
    expect(urls).toEqual(Array(2).fill(`https://yokocho.build/${file}?v=${version}`));
    for (const path of [`/${file}?v=${version}`, `/${file}`]) {
      const res = await request(path);
      expect(res.status, path).toBe(200);
      expect(res.type, path).toContain("image/png");
      expect(res.body.equals(dist(file)), path).toBe(true);
    }
  });

  it("Omnis の全13図を原稿と同じ WebP で配信する", async () => {
    const html = (await request("/guides/omnis/")).body.toString();
    const images = [...html.matchAll(/<img [^>]*src="(\/_astro\/(fig-[^.]+)\.[^"]+\.webp)"/g)];
    expect(images).toHaveLength(13);
    for (const [, path, name] of images) {
      const res = await request(path);
      expect(res.status, path).toBe(200);
      expect(res.type).toContain("image/webp");
      const original = readFileSync(resolve(root, "src/content/native-guides/omnis/images", `${name}.webp`));
      expect(res.body.equals(original), path).toBe(true);
    }
  });

  it("実在するハッシュ付きファイルは、すべて 1 年間保存させる", async () => {
    expect(assets.map((file) => file.split(".").pop())).toEqual(expect.arrayContaining(["css", "js", "webp", "woff2"]));
    for (const file of assets) {
      const res = await request(`/_astro/${file}`);
      expect(res.status, file).toBe(200);
      expect(res.cache, file).toBe(LONG_CACHE);
      expect(res.body.equals(dist(`_astro/${file}`)), file).toBe(true);
    }
  });

  it.each(["/_astro/nonexistent-asset.css", "/_astro/Layout.00000000.css", "/_astro/nonexistent.00000000.js", "/_astro/", "/_headers"])(
    "存在しない %s は 404 を返し、長期キャッシュを付けない",
    async (path) => {
      const res = await request(path);
      expect(res.status).toBe(404);
      expect(res.cache ?? "").not.toMatch(/immutable|max-age=[1-9]/);
    }
  );

  it.each(["/", "/guides/omnis/", "/en/guides/omnis/", "/data/guides-ja.json", "/og/omnis.png", "/favicon.svg"])(
    "名前にハッシュのない %s は、毎回更新を確かめさせる",
    async (path) => {
      expect(await request(path)).toMatchObject({ status: 200, cache: "public, max-age=0, must-revalidate" });
    }
  );

  it.each(["/en", "/guides", "/guides/corne-classic", "/en/guides/corne-classic", "/share/corne-classic"])(
    "%s は末尾スラッシュ付きへ転送する",
    async (path) => {
      expect(await request(path)).toMatchObject({ status: 307, location: `${path}/` });
    }
  );
});
