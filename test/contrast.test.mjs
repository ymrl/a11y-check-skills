import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseColor,
  contrastRatio,
  isLargeText,
  judge,
} from "../src/code/scripts/contrast.mjs";

const close = (a, b, tolerance = 0.01) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} と ${b} の差が ${tolerance} 以上`);

test("色の記法を解釈できる", () => {
  assert.deepEqual(parseColor("#fff"), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor("#000000"), { r: 0, g: 0, b: 0, a: 1 });
  assert.deepEqual(parseColor("white"), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor("rgb(18, 52, 86)"), { r: 18, g: 52, b: 86, a: 1 });
  assert.deepEqual(parseColor("#12345678").a, 0x78 / 255);

  const hsl = parseColor("hsl(0 0% 100%)");
  close(hsl.r, 255);
  close(hsl.g, 255);
  close(hsl.b, 255);

  const red = parseColor("hsl(0, 100%, 50%)");
  close(red.r, 255);
  close(red.g, 0);
  close(red.b, 0);

  assert.throws(() => parseColor("にほんご"), /色を解釈できません/);
});

test("既知のコントラスト比を再現する", () => {
  // 黒と白は最大値の 21:1
  close(contrastRatio("#000", "#fff"), 21);
  // 同じ色は 1:1
  close(contrastRatio("#4a90d9", "#4a90d9"), 1);
  // #767676 は白背景で AA をちょうど満たす代表的な色
  close(contrastRatio("#767676", "#ffffff"), 4.54, 0.02);
  // 前景と背景を入れ替えても比は変わらない
  close(contrastRatio("#fff", "#767676"), contrastRatio("#767676", "#fff"));
});

test("半透明の前景色は背景と合成してから計算する", () => {
  // 白背景に 50% の黒は #808080 相当になる
  close(
    contrastRatio("rgba(0,0,0,0.5)", "#ffffff"),
    contrastRatio("rgb(127.5,127.5,127.5)", "#ffffff"),
    0.01
  );
  // 完全に透明なら背景と同じで 1:1
  close(contrastRatio("rgba(0,0,0,0)", "#123456"), 1);
});

test("大きなテキストの判定", () => {
  assert.equal(isLargeText(16, false), false);
  assert.equal(isLargeText(23.9, false), false);
  assert.equal(isLargeText(24, false), true);
  assert.equal(isLargeText(18, true), false);
  assert.equal(isLargeText(18.66, true), true);
});

test("AA の判定が基準値と一致する", () => {
  // 通常テキストは 4.5:1 が必要
  const normal = judge({ fg: "#767676", bg: "#fff" });
  assert.equal(normal.required, 4.5);
  assert.equal(normal.passAA, true);

  const failing = judge({ fg: "#777777", bg: "#fff" });
  assert.equal(failing.passAA, false, "#777 は白背景で 4.5:1 に届かない");

  // 大きなテキストは 3:1 で足りる
  const large = judge({ fg: "#949494", bg: "#fff", size: 24 });
  assert.equal(large.required, 3);
  assert.equal(large.large, true);
  assert.equal(large.passAA, true);

  // --large による明示指定が size/bold より優先される
  assert.equal(judge({ fg: "#949494", bg: "#fff", size: 12, large: true }).required, 3);

  // 非テキストは 3:1
  assert.equal(judge({ fg: "#949494", bg: "#fff" }).passNonText, true);
  assert.equal(judge({ fg: "#bbbbbb", bg: "#fff" }).passNonText, false);
});

test("表示用の比率は切り上げない", () => {
  // 4.4999... を 4.5 と表示して PASS に見せてはいけない
  const r = judge({ fg: "#777777", bg: "#ffffff" });
  assert.ok(r.rounded < 4.5, `${r.rounded} が 4.5 未満であること`);
  assert.equal(r.passAA, false);
});
