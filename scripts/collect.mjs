// 波场取数 · GitHub Actions 定时采集
// 每 5 分钟采集 30 秒采样点（:03 / :33）的获胜区块，写入 data/blocks.json，
// GitHub Pages 页面打开时先读这个文件秒开补齐历史（国内直连，无需翻墙）。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const TRON = "https://api.trongrid.io/wallet/";
const SLOT = 30000, OFFSET = 3000, KEEP = 400; // 保留最近 400 期（约 3.3 小时）

async function tron(path, body) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(TRON + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body || {}),
      });
      if (r.ok) return await r.json();
    } catch (e) { /* 重试 */ }
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  throw new Error(path + " failed");
}
function norm(b) {
  const raw = b && b.block_header && b.block_header.raw_data;
  if (!raw) return null;
  const hash = String(b.blockID || "");
  let digits = "";
  for (let i = hash.length - 1; i >= 0 && digits.length < 5; i--) {
    const c = hash[i];
    if (c >= "0" && c <= "9") digits = c + digits;
  }
  while (digits.length < 5) digits = "0" + digits;
  return { height: raw.number, hash, digits, ts: raw.timestamp };
}
const slotStart = (t) => Math.floor((t - OFFSET) / SLOT) * SLOT + OFFSET;

let existing = [];
try {
  const j = JSON.parse(readFileSync("data/blocks.json", "utf8"));
  if (Array.isArray(j.blocks)) existing = j.blocks;
} catch (e) { /* 首次运行 */ }
const have = new Map(existing.map((b) => [b.tg, b]));

const head = norm(await tron("getnowblock"));
if (!head) throw new Error("no head");
const latest = slotStart(Date.now() - 1000);
const from = latest - (KEEP - 1) * SLOT;
const missing = [];
for (let tg = latest; tg >= from; tg -= SLOT) if (!have.has(tg)) missing.push(tg);

// 整段拉取区块再逐期匹配，避免逐期请求被限流
let saved = 0;
if (missing.length) {
  const oldest = missing[missing.length - 1];
  let startH = Math.max(1, head.height - Math.ceil((head.ts - oldest) / 3000) - 30);
  const blocks = [];
  while (startH <= head.height) {
    const endH = Math.min(head.height, startH + 199);
    const j = await tron("getblockbylimitnext", { startNum: startH, endNum: endH + 1 });
    const list = ((j && j.block) || []).map(norm).filter(Boolean);
    if (!list.length) break;
    blocks.push(...list);
    startH = endH + 1;
  }
  blocks.sort((a, b) => a.height - b.height);
  let i = 0;
  for (const tg of [...missing].sort((a, b) => a - b)) {
    while (i < blocks.length && blocks[i].ts < tg) i++;
    if (i < blocks.length) { have.set(tg, { tg, ...blocks[i] }); saved++; }
  }
}
const blocks = [...have.values()]
  .filter((b) => b.tg >= from)
  .sort((a, b) => b.tg - a.tg)
  .slice(0, KEEP);
mkdirSync("data", { recursive: true });
writeFileSync("data/blocks.json", JSON.stringify({ ok: true, blocks, updatedAt: Date.now() }));
console.log(`head=${head.height} missing=${missing.length} saved=${saved} total=${blocks.length} latest=${blocks[0]?.tg}`);
