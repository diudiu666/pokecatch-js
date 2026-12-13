function decide(st, chIdx, loss, now) {
  if (!st) return loss === 0 ? '记录基线/不换' : '换阵(首次且已有败场)';
  if (st.ch !== chIdx) return '换章→重置基线/不换';
  if (loss <= st.loss) return '无新失败/不换';
  if (now - st.at < 120000) return '冷却中/不换';
  return '换阵';
}
const T = 1797000000000;
const cases = [
  ['首次·无败场', null, 10, 0],
  ['首次·已有败场', null, 10, 2],
  ['同章·败场没变', { ch: 10, loss: 2, at: T - 300000 }, 10, 2],
  ['同章·新增败场', { ch: 10, loss: 2, at: T - 300000 }, 10, 3],
  ['换章', { ch: 9, loss: 1, at: T - 300000 }, 10, 1],
  ['刚换过30秒又输', { ch: 10, loss: 2, at: T - 30000 }, 10, 3],
  ['换过5分钟又输', { ch: 10, loss: 2, at: T - 300000 }, 10, 4],
];
for (const [name, st, ch, loss] of cases) {
  console.log(`${name.padEnd(14)} → ${decide(st, ch, loss, T)}`);
}
