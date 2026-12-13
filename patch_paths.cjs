const fs = require('fs');

const fixes = [
  ['gen.mjs', [
    ["fs.writeFileSync('D:/workspaces/pokecatch/pokecatch-stage.user.js', out, 'utf8');",
     "fs.writeFileSync('pokecatch-stage.user.js', out, 'utf8');"],
  ]],
  ['read_save3.cjs', [
    ["fs.writeFileSync('D:/workspaces/pokecatch/save.json'",
     "fs.writeFileSync('save.json'"],
  ]],
  ['extract_encounters.mjs', [
    ["fs.readFileSync('D:/workspaces/pokecatch/app_curl.js', 'utf8')", "fs.readFileSync('app_curl.js', 'utf8')"],
    ["fs.writeFileSync('D:/workspaces/pokecatch/encounters_full.json', JSON.stringify(table), 'utf8');",
     "fs.writeFileSync('encounters_full.json', JSON.stringify(table), 'utf8');"],
  ]],
  ['save_sync.py', [
    [`OUT = r"D:\\workspaces\\pokecatch\\live_save.json"`, `OUT = os.path.join(_HERE, "live_save.json")`],
    [`LOG = r"D:\\workspaces\\pokecatch\\live_save.log"`, `LOG = os.path.join(_HERE, "live_save.log")`],
    [`DEBUG = r"D:\\workspaces\\pokecatch\\live_debug.json"`, `DEBUG = os.path.join(_HERE, "live_debug.json")`],
    ['import json\nimport sys', 'import json\nimport os\nimport sys\n\n_HERE = os.path.dirname(os.path.abspath(__file__))'],
  ]],
];

for (const [file, reps] of fixes) {
  let s = fs.readFileSync(file, 'utf8');
  let n = 0;
  for (const [from, to] of reps) {
    if (s.includes(from)) { s = s.replace(from, to); n++; }
  }
  fs.writeFileSync(file, s, 'utf8');
  console.log(file, '替换', n, '处');
}
