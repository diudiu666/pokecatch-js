# 新机器离线安装

不依赖网络，也不依赖扩展商店。

## 1. 加载扩展

1. 解压 `tampermonkey-pokecatch.zip` 到任意目录（例如 `D:\tampermonkey-pokecatch`）；
2. 打开 Chrome，地址栏输入 `chrome://extensions`；
3. 右上角打开 **开发者模式**；
4. 点 **加载已解压的扩展程序**，选择第 1 步解压出来的目录（里面应当是 `manifest.json` 所在层）；
5. 加载后能看到「篡改猴 5.5.1」，ID 应为 `dhdgffkkebhmkfjojejmpbldmpobfkfo`。

> 包里已经预置好 `pcs.user.js`（换阵助手 v5.1.1）和 `manifest.json` 的 `content_scripts` 注入声明（`world: MAIN`），加载即生效，不需要再去篡改猴里新建脚本。

## 2. 验证扩展生效

1. 打开 <https://pokecatch-online.app/>；
2. 右下角出现「换阵」按钮 → 扩展与脚本都已生效；
3. 点开按钮，面板应显示「当前关卡（如 丰缘第10章）」「预计胜率」「当前队伍」。

## 3. 生成本地存档 JSON（可选，用于离线分析）

```bash
python save_sync.py 8766
```

游戏页面每 20 秒会把存档 POST 到 `127.0.0.1:8766/save`，落盘为 `live_save.json`。

> 常驻（推荐）：Windows 下注册登录自启，之后不用每次手动开窗口——
> `powershell -ExecutionPolicy Bypass -File autostart\install-save-sync.ps1`
> 任务名 `PokeCatch-SaveSync`，状态查询 `autostart\status-save-sync.ps1`，取消 `autostart\uninstall-save-sync.ps1`。
验证：

```bash
node verify_save.mjs
```

不想跑服务时，也可以直接离线解析 Chrome 的 LevelDB：

```bash
node read_save3.cjs     # 生成 save.json
```

## 4. 常见问题

| 现象 | 处理 |
|---|---|
| 启动 Chrome 提示「请停用开发者模式扩展程序」 | 点「保留」 |
| `chrome://extensions` 里篡改猴显示 ⚠ 警告 | 解压版扩展的正常提示，不影响功能 |
| 右下角没有「换阵」 | 确认加载的是解压目录（不是 zip），且 `pcs.user.js` 在目录里 |
| 面板里出现两个按钮 | 篡改猴里还存着旧脚本，删掉它，或让新版自动清理（每 2 秒） |
| `verify_save.mjs` 说没有 live_save.json | 先启动 `save_sync.py`，再打开游戏等 20 秒 |
| 更新插件后没生效 | **换完文件必须在 `chrome://extensions` 点「篡改猴」卡片上的「重新加载」**，再回游戏页 F5；只按 F5 拿到的是扩展缓存的旧脚本。面板标题会显示版本号（如「换阵 v5.6.1」）用来确认 |
| 招式列表里看不到「已禁用」 | 正常：游戏自己会裁掉同属性里威力不递增的招（例如毒刺水母没有水之波动/泡沫光线），所以我们禁的招本来就不在它的招式表里。v5.10.0 起不再写 ban |
| 换阵提示反复出现 | v5.8.0 起「方案锁定」：定下后 10 分钟内不改，之后也只有新方案好 ≥10% 或锁定方案续航不达标才换；想立刻按当前情况重挑 → 详情里点「重新计算」 |
| 推荐在小怪之间来回换 | v5.7.1 起沿途目标改用「最近 10 场实测平均」，当前这一场只显示不参与打分；第一次进新章还没有样本时会先用该章遇敌池，打几场后自动稳定 |
| 小怪打不过 / 队伍只针对首领 | v5.7.0 起当前对手重新参与打分，另有「方案锁定」（10 分钟 / 阵亡+3 / 换章才重算）避免来回变了。想立刻按新对手重算 → 详情里点「重新计算」 |
| 换阵后又提示换阵 / 反复换 | v5.6.0 起：正在打的普通训练家只展示不参与打分（每刷新一换对手，否则推荐会跟着抖）；自动换阵有 10 分钟硬间隔、同一套阵容不重复换、只差 1 只不换 |
| 点「换阵」没反应/面板空白 | v5.5.2 起：渲染异常也会把面板展开并写明原因；扩展重载后节点被摘掉会自动挂回。仍无反应就刷新一次页面 |
| 点「进度」后被自动弹回冒险 | v5.4.1 起已修：以前的自动「继续」会误点进度页那个大红按钮；现在只点过场/标题页的继续，且你操作后 8 秒内不动手 |
| 重启后 `live_save.json` 不再更新 | 跑 `autostart\status-save-sync.ps1` 看任务/端口；没注册就跑 `install-save-sync.ps1`，端口被旧实例占用就先 `uninstall-save-sync.ps1` |

## 关于篡改猴

本仓库附带的篡改猴（Tampermonkey 5.5.1）**未做任何修改**，仅预置了本项目的注入声明与脚本。
其版权归原作者 Jan Biniok 所有（见包内 LICENSE）。这里附带只是为了新机器离线安装方便；
如权利人反对，将立即移除，改用官方渠道安装：

- Chrome 应用商店搜索 Tampermonkey
- 或官网 <https://www.tampermonkey.net/>
