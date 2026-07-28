#!/usr/bin/env node
// スキルを .claude/skills/ へインストールする。
//   npx @ymrl/a11y-check-skills install            プロジェクトの ./.claude/skills/ へ
//   npx @ymrl/a11y-check-skills install --user     ~/.claude/skills/ へ
//   npx @ymrl/a11y-check-skills install --force    既存を上書き

import { cp, mkdir, readFile, writeFile, rm, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = join(pkgRoot, "skills");

const USAGE = `@ymrl/a11y-check-skills — アクセシビリティチェック用スキル

使い方:
  npx @ymrl/a11y-check-skills install [オプション]
  npx @ymrl/a11y-check-skills list

オプション:
  --user        ~/.claude/skills/ にインストールする (すべてのプロジェクトで使える)
  --project     ./.claude/skills/ にインストールする (既定)
  --dir <path>  インストール先を明示する
  --force       既存のインストールを確認せず上書きする
  --help        このヘルプを表示

インストールされるスキル:
  a11y-check-code   ソースコードを対象にしたアクセシビリティチェック
  a11y-check-page   動作しているページを対象にしたアクセシビリティチェック
                    (Playwright MCP / Chrome DevTools MCP / playwright-cli のいずれかが必要)
`;

async function readVersion() {
  try {
    return JSON.parse(await readFile(join(skillsDir, "VERSION"), "utf8"));
  } catch {
    return null;
  }
}

async function install(argv) {
  if (!existsSync(skillsDir)) {
    process.stderr.write(
      "skills/ が見つかりません。パッケージが正しくビルドされていない可能性があります。\n"
    );
    return 1;
  }

  const force = argv.includes("--force");
  const dirIndex = argv.indexOf("--dir");
  let target;
  if (dirIndex !== -1) {
    if (!argv[dirIndex + 1]) {
      process.stderr.write("--dir にはパスを指定してください\n");
      return 1;
    }
    target = resolve(argv[dirIndex + 1]);
  } else if (argv.includes("--user")) {
    target = join(homedir(), ".claude", "skills");
  } else {
    target = join(process.cwd(), ".claude", "skills");
  }

  const version = await readVersion();
  await mkdir(target, { recursive: true });

  const names = (await readdir(skillsDir, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  for (const name of names) {
    const dest = join(target, name);
    if (existsSync(dest)) {
      let existing = null;
      try {
        existing = JSON.parse(await readFile(join(dest, ".a11y-check-version"), "utf8"));
      } catch {
        /* 手動で置かれたものか、古い形式 */
      }
      if (!force) {
        const from = existing ? `${existing.version} (axe-core ${existing.axeCore})` : "不明なバージョン";
        process.stderr.write(
          `${dest} は既に存在します (${from})。\n` +
            `上書きするには --force を付けて再実行してください。\n`
        );
        return 1;
      }
      await rm(dest, { recursive: true, force: true });
    }
    await cp(join(skillsDir, name), dest, { recursive: true });
    if (version) {
      await writeFile(
        join(dest, ".a11y-check-version"),
        JSON.stringify(version, null, 2) + "\n",
        "utf8"
      );
    }
    process.stdout.write(`installed: ${dest}\n`);
  }

  process.stdout.write(
    `\n${names.length} 個のスキルをインストールしました。\n` +
      `Claude Code で /${names[0]} のように呼び出せます。\n` +
      `a11y-check-page には以下のいずれかが必要です:\n` +
      `  claude mcp add playwright npx @playwright/mcp@latest\n` +
      `  claude mcp add chrome-devtools npx chrome-devtools-mcp@latest\n` +
      `  npm install -g @playwright/cli@latest\n`
  );
  return 0;
}

async function list() {
  const version = await readVersion();
  if (version) {
    process.stdout.write(
      `${version.package}@${version.version} (axe-core ${version.axeCore})\n\n`
    );
  }
  const names = (await readdir(skillsDir, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  for (const name of names) {
    const md = await readFile(join(skillsDir, name, "SKILL.md"), "utf8");
    const desc = md.match(/^description:\s*(.+)$/m)?.[1] ?? "";
    process.stdout.write(`${name}\n  ${desc.slice(0, 100)}...\n\n`);
  }
  return 0;
}

const argv = process.argv.slice(2);
const command = argv[0];

if (!command || command === "--help" || command === "help" || command === "-h") {
  process.stdout.write(USAGE);
} else if (command === "install") {
  process.exitCode = await install(argv.slice(1));
} else if (command === "list") {
  process.exitCode = await list();
} else {
  process.stderr.write(`不明なコマンド: ${command}\n\n${USAGE}`);
  process.exitCode = 1;
}
