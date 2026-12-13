const fs = require('fs');
const tp = 'D:/workspaces/pokecatch/stage_template.js';
let t = fs.readFileSync(tp, 'utf8');

const anchor = `      (fights.length > 1 ? \` · 联盟连战 \${fights.length} 场\` : '')));
    panel.appendChild(s1);`;

const add = `      (fights.length > 1 ? \` · 联盟连战 \${fights.length} 场\` : '')));
    if (fights.length > 1) {
      s1.appendChild(el('div', 'pcs-note', '连战首领：' + fights.map(f => f.who).join(' → ')));
    }
    if (!liveNow && save.adv && save.adv.battle && save.adv.battle.trainer) {
      s1.appendChild(el('div', 'pcs-note',
        \`当前在打「\${save.adv.battle.trainer}」（非首领），不按它换阵；打不过就是等级不够，先挂机升级\`));
    }
    panel.appendChild(s1);`;

if (t.includes('连战首领：')) {
  console.log('已有多首领显示');
} else if (t.includes(anchor)) {
  t = t.replace(anchor, add);
  console.log('已加多首领 + 小怪提示');
} else {
  console.log('锚点未匹配');
}

fs.writeFileSync(tp, t, 'utf8');
