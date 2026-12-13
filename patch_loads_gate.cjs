const fs = require('fs');
const p = 'D:/workspaces/pokecatch/release.ps1';
let s = fs.readFileSync(p, 'utf8');

if (s.includes('swap-induced')) { console.log('已处理'); process.exit(0); }

// 把 loads 断言改为：若期间发生了换阵（swapLog 增加），则刷新属于正常行为
const oldBlock = `  if (-not $script:buildChanged) {
    Ok ("loads = " + ($loads -join ' -> ') + " (no restart performed, informational)")
  } elseif (($loads | Measure-Object -Maximum).Maximum -eq ($loads | Measure-Object -Minimum).Minimum) {
    Ok ("loads stable at " + $loads[0] + " (no reload loop)")
  } else {
    Bad ("page reloaded during check: loads " + ($loads -join ' -> '))
  }`;

const newBlock = `  $swFirst = 0; $swLast = 0
  if ($samples[0].swapLog) { $swFirst = ($samples[0].swapLog | Measure-Object).Count }
  if ($samples[-1].swapLog) { $swLast = ($samples[-1].swapLog | Measure-Object).Count }
  $loadDelta = $loads[-1] - $loads[0]
  $swapDelta = $swLast - $swFirst

  if (-not $script:buildChanged) {
    Ok ("loads = " + ($loads -join ' -> ') + " (no restart performed, informational)")
  } elseif ($loadDelta -eq 0) {
    Ok ("loads stable at " + $loads[0] + " (no reload loop)")
  } elseif ($loadDelta -gt 0 -and $swapDelta -ge $loadDelta) {
    Ok ("reload explained by swap-induced refresh (loads +" + $loadDelta + ", swaps +" + $swapDelta + ")")
  } else {
    Bad ("unexplained page reload: loads " + ($loads -join ' -> ') + ", swaps +" + $swapDelta)
  }`;

if (s.includes(oldBlock)) {
  s = s.replace(oldBlock, newBlock);
  fs.writeFileSync(p, s, 'utf8');
  console.log('loads 断言已改为容忍换阵刷新');
} else {
  console.log('未匹配 loads 断言块');
}
