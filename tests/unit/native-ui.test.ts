/** 組み立て中の操作のうち、画面に依存しない判断。 */
import { describe, expect, it } from "vitest";
import { readDone } from "../../src/scripts/build-progress";
import { related } from "../../src/scripts/screw-links";
import { sectionStep } from "../../src/scripts/section-keys";

describe("j / k の節送り", () => {
  type Key = Parameters<typeof sectionStep>[0];
  const key = (patch: Partial<Key> = {}): Key =>
    ({ key: "j", isComposing: false, keyCode: 74, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, target: null, ...patch });
  const page = (open = false) => ({ querySelector: () => (open ? {} : null) }) as unknown as Document;
  const inside = (matches: boolean) => ({ closest: () => (matches ? {} : null) }) as unknown as Element;

  it("j で次、k で前へ送り、ほかのキーは使わない", () => {
    expect(sectionStep(key(), page())).toBe(1);
    expect(sectionStep(key({ key: "k" }), page())).toBe(-1);
    expect(sectionStep(key({ key: "l" }), page())).toBe(0);
    expect(sectionStep(key({ target: inside(false) }), page())).toBe(1);
  });

  it.each([
    ["入力欄の中", { target: inside(true) }], ["変換中", { isComposing: true }], ["変換中（keyCode 229）", { keyCode: 229 }],
    ["Ctrl と同時", { ctrlKey: true }], ["⌘ と同時", { metaKey: true }], ["処理済みのキー", { defaultPrevented: true }],
  ])("%sでは何もしない", (_, patch) => expect(sectionStep(key(patch), page())).toBe(0));

  it("図や目次を開いている間は何もしない", () => expect(sectionStep(key(), page(true))).toBe(0));
});

describe("ネジの連動", () => {
  const mark = (screw: string, ...joints: string[]) => ({ screw, joints });
  it("締結箇所が分かる者どうしは箇所で、早見表とは長さでつなぐ", () => {
    expect(related(mark("M2x5"), mark("M2x5", "cradles"))).toBe(true);
    expect(related(mark("M2x5", "cradles"), mark("M2x5", "cradles"))).toBe(true);
    expect(related(mark("M2x5", "usb-boards", "optical-board"), mark("M2x5", "optical-board"))).toBe(true);
    expect(related(mark("M2x5", "main-boards"), mark("M2x5", "cradles"))).toBe(false);
    expect(related(mark("M2x5"), mark("M2x6"))).toBe(false);
  });
});

describe("組立済みの記録", () => {
  const storage = (value: string | null) => ({ getItem: () => value });
  it("保存した ID だけを読み、壊れた値は空として扱う", () => {
    expect([...readDone(storage('["phase-1-1","phase-4-13"]'), "k")]).toEqual(["phase-1-1", "phase-4-13"]);
    for (const broken of [null, "", "{", '{"a":1}', "3"]) expect(readDone(storage(broken), "k").size).toBe(0);
    expect([...readDone(storage('["a",1,null]'), "k")]).toEqual(["a"]);
  });
});
