import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const IS_WIN = process.platform === "win32";

const VERCEL_PROJECT = "daltosaju";
const VERCEL_SCOPE = "dockc";

const IGNORED_PREFIXES = ["VERCEL", "NX_", "TURBO_"];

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

function parseEnvFile(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) return map;

  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eqIndex + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1).replace(/\\([nr"\\])/g, (_, ch) => {
        if (ch === "n") return "\n";
        if (ch === "r") return "\r";
        return ch;
      });
    } else if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
      value = value.slice(1, -1);
    }

    map.set(key, value);
  }
  return map;
}

function isIgnoredKey(key) {
  return IGNORED_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}_`) || key.startsWith(prefix));
}

const CACHE_REL_PATH = path.join(".vercel", ".env-sync-cache.json");

function computeEnvKeyHash(key, value) {
  const clean = String(value ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "");
  return createHash("sha256").update(`${key}\0${clean}`, "utf8").digest("hex");
}

function readProjectBinding() {
  const p = path.join(ROOT_DIR, ".vercel", "project.json");
  if (fs.existsSync(p)) {
    try {
      const j = JSON.parse(fs.readFileSync(p, "utf8"));
      if (j?.projectId) return `${j.orgId || ""}:${j.projectId}`;
    } catch {
      // fall through
    }
  }
  const repoPath = path.join(ROOT_DIR, ".vercel", "repo.json");
  if (fs.existsSync(repoPath)) {
    try {
      const r = JSON.parse(fs.readFileSync(repoPath, "utf8"));
      return `${r?.orgId || VERCEL_SCOPE}:${VERCEL_PROJECT}`;
    } catch {
      return `${VERCEL_SCOPE}:${VERCEL_PROJECT}`;
    }
  }
  return null;
}

function readEnvHashCache() {
  const binding = readProjectBinding();
  if (!binding) return null;
  const cachePath = path.join(ROOT_DIR, CACHE_REL_PATH);
  if (!fs.existsSync(cachePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    if (
      parsed?.version === 1 &&
      parsed?.projectBinding === binding &&
      parsed?.envFile === ".env.local" &&
      parsed?.keyHashes &&
      typeof parsed.keyHashes === "object"
    ) {
      return parsed.keyHashes;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeEnvHashCache(keyHashes) {
  const binding = readProjectBinding();
  if (!binding) return;
  const cachePath = path.join(ROOT_DIR, CACHE_REL_PATH);
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(
    cachePath,
    `${JSON.stringify(
      {
        version: 1,
        projectBinding: binding,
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
    const link = run("npx", [
      "vercel",
      "link",
      "--yes",
      "--project",
      VERCEL_PROJECT,
      "--scope",
      VERCEL_SCOPE,
    ]);
    if (link.status !== 0) {
      console.error("❌ Vercel 프로젝트 연결에 실패했습니다.");
      process.exit(1);
    }
  }
}

const localEnvPath = path.join(ROOT_DIR, ".env.local");
if (!fs.existsSync(localEnvPath)) {
  console.error("❌ .env.local 파일이 없습니다.");
  process.exit(1);
}

const forcePush = process.argv.includes("--force");
const localEnv = parseEnvFile(localEnvPath);
const candidateEntries = [];
const localHashes = {};
for (const [key, val] of localEnv.entries()) {
  if (isIgnoredKey(key) || val.length === 0) continue;
  candidateEntries.push([key, val]);
  localHashes[key] = computeEnvKeyHash(key, val);
}

if (!forcePush && candidateEntries.length > 0) {
  const cachedHashes = readEnvHashCache();
  if (
    cachedHashes &&
    candidateEntries.every(([key]) => cachedHashes[key] && cachedHashes[key] === localHashes[key])
  ) {
    console.log(
      `✓ [빠른 통과] .env.local 변경된 환경변수 없음 (캐시 ${candidateEntries.length}개 키 일치 — Vercel 업로드 생략)`
    );
    process.exit(0);
  }
}

console.log("=== 로컬 .env.local → Vercel Development 동기화 ===\n");
ensureVercelReady();

// 1. 현재 Vercel Development 메타데이터(target 목록) 조회
const lsRes = run("npx", ["vercel", "env", "ls", "--environment", "development", "--json"], {
  stdio: "pipe",
});
if (lsRes.status !== 0) {
  console.error("❌ Vercel 환경변수 목록 조회에 실패했습니다.");
  if (lsRes.stderr) console.error(lsRes.stderr.trim());
  process.exit(1);
}

const remoteMetaByKey = new Map();
const lsData = JSON.parse(lsRes.stdout || "{}");
for (const item of lsData.envs || []) {
  const key = item.key || item.name;
  if (!key) continue;
  const targets = Array.isArray(item.target) ? item.target : [];
  if (!remoteMetaByKey.has(key)) {
    remoteMetaByKey.set(key, []);
  }
  remoteMetaByKey.get(key).push(targets);
}

// 2. 현재 Vercel Development 값을 임시 파일로 받아 로컬과 비교 (값 출력 금지)
const tmpFile = path.join(os.tmpdir(), `daltosaju-env-check-${process.pid}-${Date.now()}.env`);
let remoteEnv;
try {
  const pullRes = run("npx", ["vercel", "env", "pull", tmpFile, "--yes"], { stdio: "pipe" });
  if (pullRes.status !== 0) {
    console.error("❌ 기존 Vercel Development 값을 불러오지 못했습니다.");
    process.exit(1);
  }
  remoteEnv = parseEnvFile(tmpFile);
} finally {
  if (fs.existsSync(tmpFile)) {
    fs.unlinkSync(tmpFile);
  }
}

let addedCount = 0;
let updatedCount = 0;
let unchangedCount = 0;
let skippedProtectedCount = 0;
const nextCacheHashes = { ...(readEnvHashCache() || {}) };

function buildEnvAddArgs(key, { force = false } = {}) {
  const args = ["vercel", "env", "add", key, "--environment", "development"];
  if (key.startsWith("NEXT_PUBLIC_") || key.startsWith("VITE_")) {
    args.push("--type", "config");
  }
  if (force) {
    args.push("--force");
  }
  args.push("--yes");
  return args;
}

function logRedactedFailure(res, secretValue) {
  const raw = (res.stderr || res.stdout || "").trim();
  if (!raw) return;
  const safe = secretValue ? raw.split(secretValue).join("[REDACTED]") : raw;
  console.error(safe);
}

for (const [key, localValue] of localEnv.entries()) {
  if (isIgnoredKey(key) || localValue.length === 0) continue;

  const hasRemote = remoteEnv.has(key);
  if (!forcePush && hasRemote && remoteEnv.get(key) === localValue) {
    unchangedCount += 1;
    nextCacheHashes[key] = localHashes[key];
    continue;
  }

  if (!hasRemote) {
    const addRes = run("npx", buildEnvAddArgs(key), {
      stdio: "pipe",
      input: localValue,
    });
    if (addRes.status !== 0) {
      console.error(`❌ ${key}: 추가 실패`);
      logRedactedFailure(addRes, localValue);
      process.exit(1);
    }
    console.log(`➕ ${key}: Vercel Development에 새로 추가됨`);
    addedCount += 1;
    nextCacheHashes[key] = localHashes[key];
    continue;
  }

  // 이미 Development에 존재하면서 값이 다른 경우: Production/Preview와 공유 중이면 덮어쓰지 않음
  const targetGroups = remoteMetaByKey.get(key) || [];
  const hasDevOnlyEntry = targetGroups.some(
    (targets) => targets.length === 1 && targets[0] === "development"
  );
  const sharedWithProdOrPreview = targetGroups.some(
    (targets) => targets.includes("production") || targets.includes("preview")
  );

  if (sharedWithProdOrPreview && !hasDevOnlyEntry) {
    console.log(
      `⚠️  ${key}: Vercel에서 Production/Preview와 함께 묶여 있어 자동 덮어쓰기를 건너뛰었습니다. (운영 키 보호)`
    );
    skippedProtectedCount += 1;
    delete nextCacheHashes[key];
    continue;
  }

  const updateRes = run("npx", buildEnvAddArgs(key, { force: true }), {
    stdio: "pipe",
    input: localValue,
  });
  if (updateRes.status !== 0) {
    console.error(`❌ ${key}: 업데이트 실패`);
    logRedactedFailure(updateRes, localValue);
    process.exit(1);
  }
  console.log(`🔄 ${key}: Vercel Development 값 업데이트 완료`);
  updatedCount += 1;
  nextCacheHashes[key] = localHashes[key];
}

writeEnvHashCache(nextCacheHashes);

console.log(
  `\n✅ 완료 — 추가 ${addedCount}개 / 업데이트 ${updatedCount}개 / 변동 없음 ${unchangedCount}개` +
    (skippedProtectedCount > 0 ? ` / 운영 보호 건너뜀 ${skippedProtectedCount}개` : "")
);
