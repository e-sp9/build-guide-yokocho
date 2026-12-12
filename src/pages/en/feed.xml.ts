import type { APIRoute } from "astro";
import { getGuides } from "../../lib/content";
import { buildFeed } from "../../lib/feed";

export const prerender = true;

export const GET: APIRoute = async () =>
  new Response(buildFeed(await getGuides(), "en"), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
