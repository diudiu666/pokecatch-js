const fs = require('fs');

// ---------- gen.mjs：带上地区内序号 ----------
const gp = 'D:/workspaces/pokecatch/gen.mjs';
let g = fs.readFileSync(gp, 'utf8');
if (!g.includes('ir: c.inRegion')) {
  g = g.replace("n: c.name, r: c.region, cap: c.cap, ace: c.ace, cn: CHAPTER_CN[c.idx] || null,",
                "n: c.name, r: c.region, ir: c.inRegion, cap: c.cap, ace: c.ace, cn: CHAPTER_CN[c.idx] || null,");
  fs.writeFileSync(gp, g, 'utf8');
  console.log('gen.mjs: 已加 ir');
} else console.log('gen.mjs: 已有 ir');

// ---------- 模板 ----------
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

// 章节显示名：丰缘第9章
if (!t.includes('const chLabel')) {
  const anchor = '  // 进化家族根（游戏 famHead 同义）';
  const fn = [
    '  // 章节显示名：用游戏里的说法（地区名 + 地区内第几章）',
    '  const chLabel = idx => {',
    '    const c = chapters[idx];',
    '    if (!c) return "第" + idx + "章";',
    '    const reg = REGION_CN[c.r] || c.r || "";',
    '    return reg + "第" + (c.ir != null ? c.ir : "?") + "章";',
    '  };',
    '',
    '',
  ].join('\n');
  t = t.replace(anchor, fn + anchor);
}

// 诊断信息
t = t.replace('const info = `第${chIdx}章 · 败场 ${loss}', 'const info = `${chLabel(chIdx)} · 败场 ${loss}');
t = t.replace('记录 ${st ? `第${st.ch}章/败${st.loss}` : \'无\'}', '记录 ${st ? `${chLabel(st.ch)}/败${st.loss}` : \'无\'}');

// 面板标题
t = t.replace('s1.appendChild(el(\'div\', \'\', ch ? `第 ${chIdx} 章 · ${ch.cn || ch.n}（${REGION_CN[ch.r] || ch.r}）` : `第 ${chIdx} 章`));',
              's1.appendChild(el(\'div\', \'\', ch ? `${chLabel(chIdx)} · ${ch.cn || ch.n}` : `第 ${chIdx} 章`));');

// debug 里补 chLabel
if (!t.includes('chLabel:')) {
  t = t.replace("        ch: (adv.chapter != null) ? adv.chapter + 1 : null,",
                "        ch: (adv.chapter != null) ? adv.chapter + 1 : null,\n        chLabel: (adv.chapter != null) ? chLabel(adv.chapter + 1) : null,");
}

t = t.replace('// @version      5.0.0', '// @version      5.1.0').replace("const VERSION = '5.0.0';", "const VERSION = '5.1.0';");
fs.writeFileSync(tp, t, 'utf8');
console.log('模板: chLabel', t.includes('const chLabel'), '| info', t.includes('${chLabel(chIdx)} · 败场'), '| 标题', t.includes('${chLabel(chIdx)} · ${ch.cn'));
