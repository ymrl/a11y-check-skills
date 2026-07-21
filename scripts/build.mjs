#!/usr/bin/env node
// src/ から skills/ を生成する。
// 共通リファレンス (src/shared) を両スキルの references/ へ複製し、
// axe-core の axe.min.js を a11y-check-page/assets/ へ取り込む。

import { cp, mkdir, rm, readFile, writeFile, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");
const out = join(root, "skills");

/** スキルごとの構成。src/<dir> の内容 + src/shared を references/ に展開する */
const SKILLS = [
  { name: "a11y-check-code", dir: "code" },
  { name: "a11y-check-page", dir: "page", axe: true },
];

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) files.push(...(await listFiles(p)));
    else files.push(p);
  }
  return files;
}

async function main() {
  await rm(out, { recursive: true, force: true });

  const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  let axeVersion = null;

  for (const skill of SKILLS) {
    const dest = join(out, skill.name);
    const skillSrc = join(src, skill.dir);

    if (!existsSync(join(skillSrc, "SKILL.md"))) {
      throw new Error(`SKILL.md がありません: ${join(skillSrc, "SKILL.md")}`);
    }

    await mkdir(join(dest, "references"), { recursive: true });

    // スキル固有のファイル
    await cp(skillSrc, dest, { recursive: true });

    // 共通リファレンス
    await cp(join(src, "shared"), join(dest, "references"), { recursive: true });

    // axe-core の同梱
    if (skill.axe) {
      const axePkgPath = join(root, "node_modules", "axe-core", "package.json");
      const axeMinPath = join(root, "node_modules", "axe-core", "axe.min.js");
      if (!existsSync(axeMinPath)) {
        throw new Error(
          "node_modules/axe-core/axe.min.js が見つかりません。先に依存関係をインストールしてください。"
        );
      }
      axeVersion = JSON.parse(await readFile(axePkgPath, "utf8")).version;
      await mkdir(join(dest, "assets"), { recursive: true });
      await cp(axeMinPath, join(dest, "assets", "axe.min.js"));
      await writeFile(
        join(dest, "assets", "VERSION"),
        `axe-core ${axeVersion}\n`,
        "utf8"
      );
    }

    // フロントマターの name がディレクトリ名と一致しているか検証する
    const skillMd = await readFile(join(dest, "SKILL.md"), "utf8");
    const m = skillMd.match(/^---\n([\s\S]*?)\n---/);
    if (!m) throw new Error(`${skill.name}: SKILL.md にフロントマターがありません`);
    const nameLine = m[1].match(/^name:\s*(.+)$/m);
    if (!nameLine || nameLine[1].trim() !== skill.name) {
      throw new Error(
        `${skill.name}: SKILL.md の name が一致しません (${nameLine?.[1]?.trim() ?? "なし"})`
      );
    }
    if (!/^description:\s*\S/m.test(m[1])) {
      throw new Error(`${skill.name}: SKILL.md に description がありません`);
    }

    const files = await listFiles(dest);
    let bytes = 0;
    for (const f of files) bytes += (await stat(f)).size;
    process.stdout.write(
      `${skill.name}: ${files.length} files, ${(bytes / 1024).toFixed(0)} KB\n`
    );
  }

  await writeFile(
    join(out, "VERSION"),
    JSON.stringify(
      { package: pkg.name, version: pkg.version, axeCore: axeVersion, builtAt: new Date().toISOString() },
      null,
      2
    ) + "\n",
    "utf8"
  );

  process.stdout.write(`\nskills/ を生成しました (${pkg.name}@${pkg.version})\n`);
}

main().catch((e) => {
  process.stderr.write(`ビルドに失敗しました: ${e.message}\n`);
  process.exitCode = 1;
});
