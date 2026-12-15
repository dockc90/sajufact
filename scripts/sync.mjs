import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const IS_WIN = process.platform === "win32";

const VERCEL_PROJECT = "daltosaju";
const VERCEL_SCOPE = "dockc";

const args = new Set(process.argv.slice(2));
const envOnly = args.has("--env-only");
const forceInstall = args.has("--install");

function run(command, commandArgs, options = {}) {
  const isBatch = IS_WIN && (command === "npm" || command === "npx");
  const bin = isBatch ? process.env.ComSpec || "cmd.exe" : command;
  const finalArgs = isBatch ? ["/d", "/c", `${command}.cmd`, ...commandArgs] : commandArgs;

  return spawnSync(bin, finalArgs, {
    cwd: ROOT_DIR,
    encoding: "utf8",
    stdio: options.stdio ?? "inherit",
    input: options.input,
  });
}

function fileHash(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function listNonEmptyEnvKeys(filePath) {
  const keys = [];
  if (!fs.existsSync(filePath)) return keys;

  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    if (value.length > 0) keys.push(key);
  }
  return keys;
}

function ensureVercelReady() {
  const whoami = run("npx", ["vercel", "whoami"], { stdio: "pipe" });
  if (whoami.status !== 0) {
    console.log("🔐 Vercel 로그인이 필요합니다. 브라우저에서 로그인을 완료해 주세요...");
    const login = run("npx", ["vercel", "login"]);
    if (login.status !== 0) {
      console.error("❌ Vercel 로그인에 실패했습니다.");
      process.exit(1);
    }
  }

  const hasProjectLink =
    fs.existsSync(path.join(ROOT_DIR, ".vercel", "project.json")) ||
    fs.existsSync(path.join(ROOT_DIR, ".vercel", "repo.json"));

  if (!hasProjectLink) {
    console.log(`🔗 Vercel 프로젝트(${VERCEL_SCOPE}/${VERCEL_PROJECT}) 연결 중...`);
    let link = run("npx", [
      "vercel",
      "link",
      "--yes",
      "--project",
      VERCEL_PROJECT,
      "--scope",
      VERCEL_SCOPE,
    ]);
    if (link.status !== 0) {
      console.log("자동 연결에 실패해 대화형 연결로 전환합니다...");
      link = run("npx", ["vercel", "link"]);
    }
    if (link.status !== 0) {
      console.error("❌ Vercel 프로젝트 연결에 실패했습니다.");
      process.exit(1);
    }
  }
}

console.log("=== DaltoSaju 개발 환경 동기화 시작 ===\n");

let hadGitWarning = false;
const lockPath = path.join(ROOT_DIR, "package-lock.json");
const lockHashBefore = fileHash(lockPath);

// [1/3] Git 최신 코드 받기
if (!envOnly) {
  console.log("[1/3] Git 최신 코드 확인 중...");
  const statusRes = run("git", ["status", "--porcelain"], { stdio: "pipe" });
  const hasDirtyFiles = (statusRes.stdout || "").trim().length > 0;

  if (hasDirtyFiles) {
    hadGitWarning = true;
    console.log("⚠️  커밋되지 않은 로컬 변경사항이 있어 git pull을 건너뛰었습니다.");
    console.log("    (변경사항을 커밋하거나 정리한 뒤 git pull을 실행해 주세요.)\n");
  } else {
    const pullRes = run("git", ["pull", "--ff-only"]);
    if (pullRes.status !== 0) {
      hadGitWarning = true;
      console.log("⚠️  자동 fast-forward pull에 실패했습니다. git status로 브랜치 상태를 확인해 주세요.\n");
    } else {
      console.log("✓ Git 최신 코드 동기화 완료\n");
    }
  }

  // [2/3] 패키지 의존성 확인
  console.log("[2/3] 패키지 의존성 확인 중...");
  const lockHashAfter = fileHash(lockPath);
  const hasNodeModules = fs.existsSync(path.join(ROOT_DIR, "node_modules"));

  if (forceInstall || !hasNodeModules || lockHashBefore !== lockHashAfter) {
    console.log("📦 패키지 변경 또는 미설치 감지 — npm install 실행 중...");
    const installRes = run("npm", ["install"]);
    if (installRes.status !== 0) {
      console.error("❌ npm install에 실패했습니다.");
      process.exit(1);
    }
    console.log("✓ 패키지 설치 완료\n");
  } else {
    console.log("✓ package-lock.json 변경 없음 — npm install 생략\n");
  }
}

// [3/3] Vercel Development 환경변수 -> .env.local 동기화
console.log(`${envOnly ? "[1/1]" : "[3/3]"} Vercel Development 환경변수(.env.local) 동기화 중...`);
ensureVercelReady();

const pullEnvRes = run("npx", ["vercel", "env", "pull", ".env.local", "--yes"]);
if (pullEnvRes.status !== 0) {
  console.error("❌ .env.local 내려받기에 실패했습니다.");
  process.exit(1);
}

const syncedKeys = listNonEmptyEnvKeys(path.join(ROOT_DIR, ".env.local"));
try {
  const linkFile = path.join(ROOT_DIR, ".vercel", "project.json");
  const repoFile = path.join(ROOT_DIR, ".vercel", "repo.json");
  const envLocalPath = path.join(ROOT_DIR, ".env.local");
  if ((fs.existsSync(linkFile) || fs.existsSync(repoFile)) && fs.existsSync(envLocalPath)) {
    let projectBinding = null;
    if (fs.existsSync(linkFile)) {
      const info = JSON.parse(fs.readFileSync(linkFile, "utf8"));
      if (info?.projectId) projectBinding = `${info.orgId || ""}:${info.projectId}`;
    } else if (fs.existsSync(repoFile)) {
      const r = JSON.parse(fs.readFileSync(repoFile, "utf8"));
      projectBinding = `${r?.orgId || VERCEL_SCOPE}:${VERCEL_PROJECT}`;
    }
    if (projectBinding) {
      const ignored = ["VERCEL", "NX_", "TURBO_"];
      const keyHashes = {};
      for (const rawLine of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eqIndex = line.indexOf("=");
        if (eqIndex <= 0) continue;
        const key = line.slice(0, eqIndex).trim();
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
        if (ignored.some((p) => key === p || key.startsWith(`${p}_`) || key.startsWith(p))) continue;
        let val = line.slice(eqIndex + 1).trim();
        if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
          val = val.slice(1, -1).replace(/\\([nr"\\])/g, (_, ch) => (ch === "n" ? "\n" : ch === "r" ? "\r" : ch));
        } else if (val.startsWith("'") && val.endsWith("'") && val.length >= 2) {
          val = val.slice(1, -1);
        }
        val = val.replace(/\r\n/g, "\n").replace(/\r/g, "");
        if (!val) continue;
        keyHashes[key] = crypto.createHash("sha256").update(`${key}\0${val}`, "utf8").digest("hex");
      }
      fs.writeFileSync(
        path.join(ROOT_DIR, ".vercel", ".env-sync-cache.json"),
        `${JSON.stringify(
          {
            version: 1,
            projectBinding,
            envFile: ".env.local",
            updatedAt: new Date().toISOString(),
            keyHashes,
          },
          null,
          2
        )}\n`,
        { encoding: "utf8", mode: 0o600 }
      );
    }
  }
} catch {
  // non-fatal
}
console.log(`✓ .env.local 동기화 완료 (유효 변수 ${syncedKeys.length}개 확인)\n`);

if (hadGitWarning) {
  console.log("⚠️  환경변수 동기화는 완료되었지만 Git은 수동 확인이 필요합니다.");
  process.exitCode = 0;
} else {
  const devCmd = IS_WIN ? "npm.cmd run dev" : "npm run dev";
  console.log(`✅ 동기화 완료! 바로 개발을 시작할 수 있습니다: ${devCmd}`);
}
