const fs = require('fs');
const p = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(p, 'utf8');

if (t.includes('contClicks')) { console.log('已有自动继续'); process.exit(0); }

const oldFn = `  function autoContinue() {
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > 150) { clearInterval(timer); return; }
      const btn = document.querySelector('button.ti-go') ||
        [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === '继续');
      if (btn && btn.offsetParent !== null) { clearInterval(timer); btn.click(); }
    }, 600);
  }`;

const newFn = `  // 自动点「继续」：每章结束/失败后需要点一下才会进下一章，这里长期驻留
  let contClicks = 0;
  let contLastAt = 0;
  const CONT_WORDS = ['继续', 'Continuer', '继续游戏'];

  function autoContinueOnce() {
    const now = Date.now();
    if (now - contLastAt < 800) return;              // 防连点
    const btns = [...document.querySelectorAll('button')];
    const btn = btns.find(b => {
      const txt = (b.textContent || '').trim();
      if (!CONT_WORDS.includes(txt)) return false;
      if (b.disabled) return false;
      if (b.offsetParent === null) return false;     // 不可见
      const r = b.getBoundingClientRect();
      return r.width > 40 && r.height > 16;          // 排除隐藏/占位
    });
    if (!btn) return;
    contLastAt = now;
    try { btn.click(); contClicks++; window.__pcsCont = contClicks; } catch (e) {}
  }

  function autoContinue() {
    autoContinueOnce();
    setInterval(autoContinueOnce, 1000);
  }`;

if (!t.includes(oldFn)) { console.log('未匹配 autoContinue'); process.exit(1); }
t = t.replace(oldFn, newFn);

// debug 上报点击次数
if (!t.includes('cont:')) {
  t = t.replace("        ver: VERSION,", "        ver: VERSION,\n        cont: (function () { try { return window.__pcsCont || 0; } catch (e) { return 0; } })(),");
}

// 面板底部显示
if (!t.includes('自动继续：')) {
  t = t.replace("    foot.appendChild(tgl);", "    foot.appendChild(tgl);\n    foot.appendChild(el('span', 'pcs-note', '　自动继续：已点 ' + (window.__pcsCont || 0) + ' 次'));");
}

t = t.replace('// @version      5.3.2', '// @version      5.3.3').replace("const VERSION = '5.3.2';", "const VERSION = '5.3.3';");
fs.writeFileSync(p, t, 'utf8');
console.log('自动继续已改为常驻:', t.includes('contClicks'));
