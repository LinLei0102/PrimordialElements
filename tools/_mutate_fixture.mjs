import fs from "node:fs";

const root = process.argv[2] || "/tmp/pe-up";
const up = root + "/scripts/upgrades.js";
let s = fs.readFileSync(up, "utf8");
s = s.replace('"Reverb"', '"Echo Chamber"');
s = s.replace('Reverb:', 'EchoChamber:');
fs.writeFileSync(up, s);

const actives = root + "/scripts/actives.js";
let a = fs.readFileSync(actives, "utf8");
a = a.replace('"Active runes"', '"Active runes"');
a += "\nvar NEW_FEATURE_TEXT = { title: \"Chronomancy\", description: \"Crystals age twice as fast.\" };\n";
fs.writeFileSync(actives, a);

const html = root + "/index.html";
let h = fs.readFileSync(html, "utf8");
h = h.replace('<p id="save_status"></p>',
  '<p id="save_status"></p>\n                <p id="new_banner">Season 2 is live: new runes await</p>');
h = h.replace('<span>Resets</span>', '<span>Rebirth Layers</span>');
fs.writeFileSync(html, h);
console.log("fixture mutated");
