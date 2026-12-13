const fs = require('fs');

// ---------- 模板：记录「面板成功渲染过」 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

if (!t.includes('__pcsPanelOk')) {
  // 在 render 的最后加标记：找 panel.classList.add('open') 之后
  t = t.replace("      panel.classList.add('open');",
                "      panel.classList.add('open');\n      window.__pcsPanelOk = true;");
  t = t.replace("        panelErr: (function () {",
                "        panelOk: (function () { try { return !!window.__pcsPanelOk; } catch (e) { return false; } })(),\n        panelErr: (function () {");
  fs.writeFileSync(tp, t, 'utf8');
  console.log('模板: panelOk 已加', t.includes('__pcsPanelOk'));
} else console.log('模板: 已有 panelOk');

// ---------- 流水线：重启时带 #pcsdebug，并在第 9 步断言面板 ----------
const rp = 'D:/workspaces/pokecatch/release.ps1';
let r = fs.readFileSync(rp, 'utf8');

r = r.replace("Start-Process $chrome -ArgumentList 'https://pokecatch-online.app/'",
              "Start-Process $chrome -ArgumentList 'https://pokecatch-online.app/#pcsdebug'");

if (!r.includes('panel render')) {
  const anchor = `  $sw = $samples[-1].swapLog`;
  const add = `  $pe = $samples[-1].panelErr
  $pok = $samples[-1].panelOk
  if ($null -ne $pe -and "$pe" -ne '') { Bad ("panel render threw: " + $pe) }
  elseif ($pok -eq $true) { Ok 'panel render ok (opened and drew)' }
  elseif ($script:buildChanged) { Bad 'panel did not render after restart (check UI)' }
  else { Ok 'panel render not exercised in this run (no restart)' }

  $sw = $samples[-1].swapLog`;
  if (r.includes(anchor)) {
    r = r.replace(anchor, add);
    console.log('流水线: 面板闸门已加');
  } else console.log('流水线: 未找到插入锚点');
}

fs.writeFileSync(rp, r, 'utf8');
