const fs = require('fs');

// 1) manifest 注入主世界
const mp = 'D:/workspaces/tampermonkey-ext/manifest.json';
const j = JSON.parse(fs.readFileSync(mp, 'utf8'));
j.content_scripts[0].world = 'MAIN';
fs.writeFileSync(mp, JSON.stringify(j, null, 2), 'utf8');
console.log('manifest.world =', j.content_scripts[0].world);

// 2) 模板：诊断里显示当前队伍 + #pcstest 轮换钩子
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

const anchor = "    sd.appendChild(el('div', 'pcs-note', lastDecide));";
const teamLine =
  "    sd.appendChild(el('div', 'pcs-note', '当前队伍：' + (save.team || []).map(u => { const mm = mons.get(u); return mm ? (nameOf(mm.id) + mm.level) : '?'; }).join(' / ')));";

if (!t.includes('当前队伍：')) {
  if (!t.includes(anchor)) { console.log('锚点未找到'); process.exit(1); }
  t = t.replace(anchor, anchor + '\n' + teamLine);
}

const hook = [
  "  // 调试：带 #pcstest 时把队伍轮换一位，验证「写存档 + 刷新」是否真的生效（只执行一次）",
  "  if (location.hash.indexOf('pcstest') >= 0 && !sessionStorage.getItem('pcsRotated')) {",
  "    setTimeout(function () {",
  "      sessionStorage.setItem('pcsRotated', '1');",
  "      try {",
  "        var sv = readSave();",
  "        if (sv && sv.team && sv.team.length > 1) applyTeam(sv.team.slice(1).concat(sv.team.slice(0, 1)));",
  "      } catch (e) {}",
  "    }, 1500);",
  "  }",
  "",
].join('\n');

if (!t.includes('pcsRotated')) {
  t = t.replace('  setTimeout(autoContinue, 800);', hook + '  setTimeout(autoContinue, 800);');
}

fs.writeFileSync(tp, t, 'utf8');
console.log('当前队伍行:', t.includes('当前队伍：'), ' 轮换钩子:', t.includes('pcsRotated'));
