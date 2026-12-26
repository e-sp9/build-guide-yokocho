import { afterEach, expect, it, vi } from "vitest";
import { loadGuideData, resetGuideData } from "../../src/scripts/data-loader";

afterEach(() => vi.restoreAllMocks());

it("uses the default cache mode on the first load and reload after a reset", async () => {
  const src = "/data/guides.json";
  const fetch = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({}));

  await loadGuideData(src);
  expect(fetch).toHaveBeenNthCalledWith(1, src, expect.objectContaining({ cache: "default" }));

  resetGuideData(src);
  await loadGuideData(src);
  expect(fetch).toHaveBeenNthCalledWith(2, src, expect.objectContaining({ cache: "reload" }));
});
