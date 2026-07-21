// ビルド結果のスキルが、Agent Skill として成立していることを検証する。
// 実行前に `pnpm run build` が必要。

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = join(root, "skills");
const SKILLS = ["a11y-check-code", "a11y-check-page"];

before(() => {
  if (!existsSync(skillsDir)) {
    throw new Error("skills/ がありません。先に `pnpm run build` を実行してください。");
  }
});

test("両方のスキルが生成されている", async () => {
  const dirs = (await readdir(skillsDir, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  assert.deepEqual(dirs, SKILLS);
});

for (const name of SKILLS) {
  test(`${name}: フロントマターが正しい`, async () => {
    const md = await readFile(join(skillsDir, name, "SKILL.md"), "utf8");
    const fm = md.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(fm, "フロントマターがある");

    const nameValue = fm[1].match(/^name:\s*(.+)$/m)?.[1].trim();
    assert.equal(nameValue, name, "name がディレクトリ名と一致する");

    const description = fm[1].match(/^description:\s*(.+)$/m)?.[1].trim();
    assert.ok(description, "description がある");
    assert.ok(description.length > 40, "description が説明として十分な長さである");
    // 日本語と英語の両方のトリガーを含める方針
    assert.match(description, /[ぁ-んァ-ン一-龥]/, "日本語のトリガーを含む");
    assert.match(description, /[Aa]ccessibility|a11y/, "英語のトリガーを含む");
  });

  test(`${name}: 共通リファレンスが同梱されている`, async () => {
    for (const f of [
      "README-checklist.md",
      "checklist-spec.md",
      "checklist-visual.md",
      "checklist-keyboard.md",
      "checklist-reflow.md",
      "checklist-semantics.md",
      "severity.md",
      "report-format.md",
    ]) {
      await access(join(skillsDir, name, "references", f));
    }
  });

  test(`${name}: SKILL.md が参照するファイルがすべて存在する`, async () => {
    const md = await readFile(join(skillsDir, name, "SKILL.md"), "utf8");
    // `references/foo.md` `scripts/foo.mjs` `assets/foo.js` の形の参照を集める
    const refs = new Set(
      [...md.matchAll(/(?:references|scripts|assets)\/[\w.-]+\.\w+/g)].map((m) => m[0])
    );
    assert.ok(refs.size > 0, "参照が1つ以上ある");
    for (const ref of refs) {
      await access(join(skillsDir, name, ref));
    }
  });
}

test("共通リファレンスは2つのスキルで完全に同一である", async () => {
  const files = await readdir(join(skillsDir, SKILLS[0], "references"));
  const shared = files.filter(
    (f) => !["component-tracing.md", "framework-notes.md"].includes(f)
  );
  for (const f of shared) {
    const a = await readFile(join(skillsDir, SKILLS[0], "references", f), "utf8");
    const b = await readFile(join(skillsDir, SKILLS[1], "references", f), "utf8");
    assert.equal(a, b, `${f} が2つのスキルで一致する`);
  }
});

test("観点 ID に重複がない", async () => {
  const dir = join(skillsDir, SKILLS[0], "references");
  const ids = new Map();
  for (const f of await readdir(dir)) {
    if (!f.startsWith("checklist-")) continue;
    const md = await readFile(join(dir, f), "utf8");
    for (const m of md.matchAll(/^### ((?:SPEC|VIS|KBD|RFL|SEM|AXE)-\d{2}):/gm)) {
      assert.ok(!ids.has(m[1]), `${m[1]} が ${ids.get(m[1])} と ${f} で重複している`);
      ids.set(m[1], f);
    }
  }
  assert.ok(ids.size > 50, `観点が十分に定義されている (${ids.size} 件)`);
});

test("すべての観点に確認手段のタグがある", async () => {
  const dir = join(skillsDir, SKILLS[0], "references");
  for (const f of await readdir(dir)) {
    if (!f.startsWith("checklist-")) continue;
    const md = await readFile(join(dir, f), "utf8");
    // 見出しごとに区切って、各ブロックに「確認手段:」があるか見る
    const blocks = md.split(/^### /m).slice(1);
    for (const block of blocks) {
      const id = block.match(/^([\w-]+):/)?.[1];
      assert.match(block, /- 確認手段: /, `${f} の ${id} に確認手段のタグがある`);
      assert.match(
        block,
        /- 確認手段: `?(code|page|both)/,
        `${f} の ${id} の確認手段が code / page / both のいずれかである`
      );
    }
  }
});

test("a11y-check-page に axe-core が同梱されている", async () => {
  const axe = await readFile(join(skillsDir, "a11y-check-page", "assets", "axe.min.js"), "utf8");
  assert.ok(axe.length > 100_000, "axe.min.js が実体を持っている");
  assert.match(axe, /axe/, "axe-core のソースである");

  const version = JSON.parse(await readFile(join(skillsDir, "VERSION"), "utf8"));
  assert.ok(version.axeCore, "VERSION に axe-core のバージョンが記録されている");
});

test("a11y-check-code にコントラスト計算スクリプトが同梱されている", async () => {
  await access(join(skillsDir, "a11y-check-code", "scripts", "contrast.mjs"));
});

test("a11y-check-page に axe 実行・フォーカス巡回スクリプトが同梱されている", async () => {
  for (const f of ["run-axe.mjs", "focus-walk.mjs", "browser.mjs"]) {
    await access(join(skillsDir, "a11y-check-page", "scripts", f));
  }
});
