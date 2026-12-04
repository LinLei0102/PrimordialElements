import fs from "node:fs";

const raw = fs.readFileSync("/tmp/pe-save-raw.txt", "utf8").trim();
const json = Buffer.from(raw, "base64").toString("utf8");
const data = JSON.parse(json);
const p = data.player;

const problems = [];
const bad = /NaN|Infinity|undefined/;
for (const [k, v] of Object.entries(p)) {
  const s = JSON.stringify(v);
  if (s && bad.test(s)) problems.push(k + " = " + s.slice(0, 60));
}
// 已解锁的目标/研究/成就一律同步解密，免得进游戏看到密文
p.decrypted_goals = (p.unlocked_goals || []).slice();
p.decrypted_research = (p.revealed_research || []).slice();
p.decrypted_feats = (p.feats || []).slice();

// 派生字段交给游戏自己算，避免把测试中途的中间值写死
delete p.engine_state;

const checks = {
  version: data.version,
  saved_at_is_number: typeof data.saved_at === "number",
  goals_unlocked: (p.unlocked_goals || []).length,
  goals_decrypted: (p.decrypted_goals || []).length,
  rune_levels: Object.fromEntries(Object.entries(p.runes).map(([k, v]) => [k, v.level])),
  cataclysms: p.cataclysms,
  alignment: p.alignment,
  tributes: p.tributes,
  infusion_levels: p.infusion_levels,
  research_revealed: (p.revealed_research || []).length,
  feats: (p.feats || []).length,
  remnant_upgrades: (p.remnant_upgrades || []).length,
  elemental_shards: p.elemental_shards,
  quintessence: p.quintessence,
  core_fill: p.core_fill,
};

const encoded = Buffer.from(JSON.stringify(data), "utf8").toString("base64");
fs.writeFileSync("save/endgame-19d34a1.txt", encoded);
console.log("problems:", problems.length ? problems : "none");
console.log("checks:", JSON.stringify(checks));
console.log("final bytes:", encoded.length);
