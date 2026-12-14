> ## 声明
>
> 本项目**完全出于学习与研究目的**，用于练习数据提取、规则复刻与工程化发布流程，不提供任何游戏作弊服务，也不修改游戏战绩。
>
> - 游戏《PokeCatch》及其角色、数据、图像版权归原作者所有；本仓库中的数值与结构信息来自对公开前端代码的阅读与整理。
> - **如有侵权，请联系删除**（提 Issue 或邮件均可，会立即处理）。
> - 运行环境**依托浏览器扩展「篡改猴」（Tampermonkey）**，脚本本身只读取存档并给出阵容建议。
> - 请勿用于商业用途。
# pokecatch

PokeCatch（pokecatch-online.app）换阵助手：从游戏代码里提取规则，用真实伤害公式为每个章节算出最优六人，并在失败后自动换阵。

## 新机器离线安装

仓库的 `dist/` 里带了**篡改猴扩展包**，新机器不必联网下载扩展商店：

1. 解压 `dist/tampermonkey-pokecatch.zip`；
2. `chrome://extensions` → 开发者模式 → **加载已解压的扩展程序** → 选解压目录；
3. 打开游戏，右下角出现「换阵」即生效。

包内已预置 `pcs.user.js`（换阵助手）与 `manifest.json` 的注入声明（`world: MAIN`），加载即用。
详细步骤与排错见 [`dist/INSTALL.md`](dist/INSTALL.md)。

> 附带的篡改猴 5.5.1 未做修改，版权归 Jan Biniok；仅为离线安装方便，如权利人反对将立即移除。
## 组成

| 文件 | 作用 |
|---|---|
| `extract2.mjs` / `lib.mjs` | 从游戏 bundle 提取数据表（POKEDEX / MOVES / STORY / TYPE_CHART / EVOLUTIONS / CONFIG） |
| `extract_encounters.mjs` | 提取全部地区的遇敌表（370 个区域） |
| `data.json` | 提取出的游戏数据 |
| `story_enriched.json` | 章节 + 首领队伍 + 等级上限 |
| `encounters_full.json` | 各区域遇敌池 |
| `stage_template.js` | 插件源码模板 |
| `gen.mjs` | 把数据注入模板，生成 `pokecatch-stage.user.js` |
| `pokecatch-stage.user.js` | 构建产物（实际注入游戏的脚本） |
| `audit.mjs` | 102 章静态审计 + 地区锁定 + 进化家族回归 |
| `test_boss.mjs` | 联盟多连战 / 首领过滤 / 沿途权重 / 实时沿途回归 |
| `verify_save.mjs` | 用真实存档复跑推荐与胜率 |
| `release.ps1` | 发布流水线：构建 → 测试 → 静态闸 → 部署 → 实机验证 → 单实例检查 |
| `save_sync.py` | 本机接收游戏页面推送的存档（`127.0.0.1:8766`） |
| `autostart/` | 存档服务开机自启（Windows 计划任务 install / uninstall / status 三个脚本） |

## 复现游戏 bundle

```bash
curl -o app_curl.js https://pokecatch-online.app/bundle/app.221fb9ce33.js
node extract2.mjs && node extract_encounters.mjs && node gen.mjs
```

## 构建与测试

```bash
node gen.mjs                 # 生成 pokecatch-stage.user.js
node audit.mjs               # 102 章静态审计
node test_boss.mjs           # 联盟多连战 / 首领 / 沿途权重
node verify_save.mjs         # 用 live_save.json 或 save.json 验证推荐
```

## 发布

```powershell
powershell -ExecutionPolicy Bypass -File release.ps1
```

流水线会依次执行：同步端点检查 → 构建 → 静态审计 → 联盟/首领/沿途测试 → 开关隔离静态闸 → 部署到扩展目录并校验哈希 → 重启浏览器等待新版本回传存档 → 用真实存档验证推荐 → 单实例 / 无刷新循环检查。任一步失败即中止，不会部署。

## 规则来源

所有判断都对齐游戏代码，不做经验估计：

- 六维：`statsOf = floor((floor(2*base*lv/100)+5) * mult)`
- 血量：`maxHp = floor(hpStat * min(2.5, 1+1.5*lv/100) * 1.1 * hpMult)`
- 伤害：`((2L/5+2) * 威力 * 攻/防 / 50 + 2) * STAB * 克制 * 1.06^等级差 * 倍率`
- 地区解锁：`(adv.unlocked||0) > 该区最后一章 || 持有该章徽章`
- 首领等级缩放：最大等级 = 章节 `ace`（复刻 `scaleTeam`）
- 沿途训练家：区域遇敌池，按 `CLASS_TYPES[sprite]` 过滤职业属性
- 进化家族：同一进化链不能同队（`holdsOne`）

## 伤害模型的口径

- **招式池按等级门槛**：只取游戏 `POKEDEX.learn` 里 `等级 ≤ 当前等级` 的招式。以前按满级招式算，25 级会被高估成 110/150 威力（实际只有 60~80）。
- **尊重游戏里的「禁用招式」**：存档里每只的 `ban` 数组按游戏 `learnOf()` 原样套用；**但禁到连一只威力>0 的招都不剩时，游戏会整体忽略禁用** —— 助手同样按这个回退，所以面板不会假装禁用生效了。
- **胜负是随机模拟**：命中（acc）、会心（1/16 ×1.5）、伤害浮动（0.85~1.00）、速度相同掷硬币，固定种子跑 120 次取百分比；同一存档每次给同一个数。
- **状态比输出更值钱（实测有效）**：游戏里 `STATUS_FX.STAT = {burn:[atk,0.75], poison:[spa,0.75], ...}`，即中毒让 boss **特攻 −25%**、灼伤让 **物攻 −25%**，还每回合掉血。传说 boss 血量 ×23.8 时，少掉 25% 伤害比多带一点输出管用得多（实测超梦这场：~10 回合才打完，队伍只能撑 ~7 回合，靠上毒把赛跑拉回来）。所以传说战评分会优先「对症状态」（boss 特攻手→中毒、物攻手→灼伤），队里没有就自动塞一只；面板会显示 boss 是否已中毒并提示缺不缺对症状态。注意：0 威力的变化招（毒粉/剧毒）游戏根本不会用，只有**带毒/灼伤副作用的攻击招**（污泥攻击、烈焰冲击、剧毒冲击等）才算数。
- **传说区域 / 团体战**：`battle.kind==='static'`/`'legend'` 就是传说战（`adv.zone` 离开区域后还会留在存档里，不能只靠它判断）。这时只把传说当目标（不再套章节首领和沿途），用「6 只同时上场、每回合全体出手」的群体模型，敌方伤害系数取游戏 `ENEMY_DAMAGE.static × battle.power`（超梦这场是 0.324）。面板改用战斗里的**实测数据**算赛跑：「还差 ~N 回合打完 / 当前血量只能撑 ~M 回合」，并提示怒气（满格那回合 boss 打全体爆发，堆肉没用要拼输出）；队伍残血会直接提醒先回血——血量是带进传说的。传说战期间**不自动换阵**，避免刷新打断战斗。
- **面板标题带版本号**（`换阵 v5.6.1`）：换完 `pcs.user.js` 必须在 `chrome://extensions` 里点「重新加载」，只按 F5 拿到的还是扩展缓存的旧脚本。
- **沿途目标用「最近 10 场的实测平均」**：每场普通战斗的对手都会记到 `pcs-route`（每章最多 10 场），选队时用这些样本的平均构成当沿途目标；当前正在打的那一场只显示、不参与打分。这样既能针对真实小怪（大钢蛇/大岩蛇这类），又不会因为下一场换了对手就重挑一次。
- **方案锁定（关键）**：推荐算好后锁定（`pcs-pin`），**定下后 10 分钟内不再改**；之后也只在「新方案好 ≥10%」或「锁定方案续航不达标」时才换。换章、锁定成员不在存档、手动点「重新计算」会立即重算。既针对真实小怪，又不会反复提示换阵。
- **推荐是幂等的**：把推荐阵容换上之后，再算一次结果一模一样（面板不会再出现「换下/换上」）。做法是「正在打的普通训练家只展示、不参与打分」——它每场都不同，参与打分会让推荐跟着抖；自动换阵另有 10 分钟硬间隔、同一套阵容不重复换、只差 1 只不换。
- **换阵时自动禁用弱招**：应用阵容时，按「同属性 + 同分类里威力×命中最高」保留，其余写进游戏存档的 `ban`；每个属性至少留一招，所以永远不会触发上面那条「禁到没招就整体忽略」的回退。面板里带绿框的精灵就是有被禁的招，悬停看具体禁了哪些。
- **「预计胜率」只算首领战**。等级到上限还打不过时，真正卡住你的是沿途连战 —— 看「续航：无回复可连打 N 场 / 本段需 M 场」，N < M 就会在路上掉。

## 存档读取

游戏存档在 Chrome 的 Local Storage（LevelDB）。插件每 20 秒把存档推送到 `127.0.0.1:8766`，由 `save_sync.py` 写成 `live_save.json`；离线时也可用 `read_save3.cjs` 直接解析 LevelDB 日志。

### 开机自启（Windows 计划任务）

存档服务要常驻，登录后自动拉起：

```powershell
powershell -ExecutionPolicy Bypass -File autostart\install-save-sync.ps1
```

- 注册计划任务 `PokeCatch-SaveSync`：**当前用户登录时**用 `pythonw.exe` 静默启动 `save_sync.py 8766`，不弹黑窗口；
- 登录时启动，另外挂一个**每 1 分钟**的守护触发：已经在跑就忽略（`MultipleInstances=IgnoreNew`，不会起第二个实例抢端口），进程被杀或崩溃后**最迟 1 分钟自动拉起**，无执行时长上限；
- 查看状态：`autostart\status-save-sync.ps1`（任务状态 / 端口监听 / 进程 / `live_save.json` 更新时间）；
- 取消自启：`autostart\uninstall-save-sync.ps1`（加 `-KeepRunning` 则只删任务、不杀进程）；
- 换端口：`-Port 8766` 注册，同时要改脚本里的推送地址（`stage_template.js` 里 `127.0.0.1:8766`）。

脚本按 `$PSScriptRoot` 定位仓库根，优先用与 `python.exe` 同目录的 `pythonw.exe`，仓库放哪个盘都不用改路径。


