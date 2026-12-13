const fs = require('fs');
const p = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(p, 'utf8');

if (t.includes('pcs-mv')) { console.log('已显示招式'); process.exit(0); }

const oldRow = `      row.appendChild(el('span', 'pcs-m', sp[1].map(tcn).join('/')));
      row.appendChild(el('span', 'pcs-m pcs-good', good.slice(0, 3).join(' ') || '—'));`;

const newRow = `      row.appendChild(el('span', 'pcs-m', sp[1].map(tcn).join('/')));
      // 招式：控制招 + 本系最强招
      const mvAll = sp[2] || [];
      const ctl = mvAll.filter(m => m[4] && m[5] >= 30)
        .sort((a, b) => (b[5] || 0) - (a[5] || 0))[0];
      const dmgBest = mvAll.filter(m => m[2] > 0)
        .sort((a, b) => (b[2] || 0) - (a[2] || 0))[0];
      const mvTxt = [];
      if (ctl) mvTxt.push(tcn(ctl[1]) + '控');      // 控制
      if (dmgBest) mvTxt.push(dmgBest[2]);
      if (mvTxt.length) row.appendChild(el('span', 'pcs-m pcs-mv', mvTxt.join('+')));
      row.appendChild(el('span', 'pcs-m pcs-good', good.slice(0, 3).join(' ') || '—'));`;

if (t.includes(oldRow)) {
  t = t.replace(oldRow, newRow);
  t = t.replace('// @version      5.3.0', '// @version      5.3.1').replace("const VERSION = '5.3.0';", "const VERSION = '5.3.1';");
  fs.writeFileSync(p, t, 'utf8');
  console.log('面板已显示招式');
} else console.log('未匹配行渲染');
