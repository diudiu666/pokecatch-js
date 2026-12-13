const fs = require('fs');

// ---------- 1. 接收端：新增 /debug ----------
const sp = 'D:/workspaces/pokecatch/save_sync.py';
let s = fs.readFileSync(sp, 'utf8');
if (!s.includes('live_debug.json')) {
  s = s.replace(
    'LOG = r"D:\\workspaces\\pokecatch\\live_save.log"',
    'LOG = r"D:\\workspaces\\pokecatch\\live_save.log"\nDEBUG = r"D:\\workspaces\\pokecatch\\live_debug.json"'
  );
  s = s.replace(
    '        if self.path.rstrip("/") not in ("/save", ""):',
    '        if self.path.rstrip("/") == "/debug":\n' +
    '            try:\n' +
    '                open(DEBUG, "w", encoding="utf-8").write(body.decode("utf-8", "replace"))\n' +
    '            except Exception:\n' +
    '                pass\n' +
    '            self.send_response(200); self._cors(); self.end_headers()\n' +
    '            self.wfile.write(b"ok"); return\n\n' +
    '        if self.path.rstrip("/") not in ("/save", ""):'
  );
  fs.writeFileSync(sp, s, 'utf8');
  console.log('server: /debug 已加');
} else {
  console.log('server: 已有 /debug');
}

// ---------- 2. 插件：回传决策状态 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');
if (!t.includes('/debug')) {
  const anchor = "  pcsSync(true);\n  setInterval(function () { pcsSync(false); }, 20000);";
  const add = [
    "  function pcsDebug() {",
    "    if (localStorage.getItem('pcs-sync') === '0') return;",
    "    try {",
    "      const sv = readSave();",
    "      const adv = (sv && sv.adv) || {};",
    "      const payload = {",
    "        at: Date.now(),",
    "        ch: (adv.chapter != null) ? adv.chapter + 1 : null,",
    "        team: (sv && sv.team) || [],",
    "        deaths: (adv.deaths || {})[adv.chapter] || 0,",
    "        battle: adv.battle ? { kind: adv.battle.kind, trainer: adv.battle.trainer } : null,",
    "        last: (function () { try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (e) { return null; } })(),",
    "        decide: lastDecide || '',",
    "        auto: (function () { try { return localStorage.getItem('pcs-auto-apply'); } catch (e) { return null; } })(),",
    "      };",
    "      fetch('http://127.0.0.1:8766/debug', { method: 'POST', mode: 'no-cors', body: JSON.stringify(payload), headers: { 'Content-Type': 'text/plain' } }).catch(function () {});",
    "    } catch (e) {}",
    "  }",
    "  pcsDebug();",
    "  setInterval(pcsDebug, 20000);",
    "",
  ].join('\n');
  t = t.replace(anchor, anchor + '\n' + add);
  fs.writeFileSync(tp, t, 'utf8');
  console.log('plugin: debug 回传已加');
} else {
  console.log('plugin: 已有 debug 回传');
}
