# -*- coding: utf-8 -*-
"""Build a PokéCatch data workbook from extracted game data."""
import json, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

BASE = r"D:\workspaces\pokecatch"
data = json.load(open(os.path.join(BASE, "data.json"), encoding="utf-8"))
zh = json.load(open(os.path.join(BASE, "i18n_zh.json"), encoding="utf-8"))
enr = json.load(open(os.path.join(BASE, "story_enriched.json"), encoding="utf-8"))

DEX = data["POKEDEX"]
MOVES = data["MOVES"]
ENC = data["ENCOUNTERS"]
CHART = data["TYPE_CHART"]
EVO = data["EVOLUTIONS"]
ITEMS = data.get("ITEM_NAMES", {})
CHS, STEPS = enr["chapters"], enr["steps"]

TYPES_ZH = {"normal": "一般", "fire": "火", "water": "水", "electric": "电", "grass": "草",
            "ice": "冰", "fighting": "格斗", "poison": "毒", "ground": "地面", "flying": "飞行",
            "psychic": "超能力", "bug": "虫", "rock": "岩石", "ghost": "幽灵", "dragon": "龙",
            "dark": "恶", "steel": "钢", "fairy": "妖精"}
REGION_ZH = {"kanto": "关都", "johto": "城都", "hoenn": "丰缘",
             "sinnoh": "神奥", "unova": "合众", "kalos": "卡洛斯"}
KIND_ZH = {"gift": "赠送", "route": "路线", "heal": "城镇", "find": "道具", "gym": "道馆",
           "static": "定点", "unlock": "解锁", "trade": "交换", "egg": "蛋", "trainer": "对战"}
CAT_ZH = {"phys": "物理", "spec": "特殊", "status": "变化"}
METHOD_ZH = {"old-rod": "旧钓竿", "good-rod": "好钓竿", "super-rod": "厉害钓竿",
             "gift": "赠送", "surf": "冲浪", "fish": "钓鱼"}

pname = {p["id"]: zh["pokemon"].get(str(p["id"]), [p["name"]])[0] for p in DEX}
mname = {k: zh["moves"].get(k, v.get("name", k)) for k, v in MOVES.items()}

HDR_FILL = PatternFill("solid", fgColor="1F3A5F")
HDR_FONT = Font(color="FFFFFF", bold=True, size=10)
THIN = Side(style="thin", color="D6DCE5")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


def style_sheet(ws, widths, wrap_cols=(), freeze="A2"):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w
    for c in ws[1]:
        c.fill, c.font = HDR_FILL, HDR_FONT
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = BORDER
    ws.row_dimensions[1].height = 26
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.border = BORDER
            c.alignment = Alignment(vertical="top", wrap_text=c.column in wrap_cols)
    ws.freeze_panes = freeze
    ws.auto_filter.ref = ws.dimensions


def evo_text(pid):
    outs = []
    for e in EVO.get(str(pid), []):
        cond = ""
        if e.get("level"):
            cond = f"Lv.{e['level']}"
        elif e.get("item"):
            cond = zh["items"].get(e["item"], ITEMS.get(e["item"], e["item"]))
        elif e.get("time"):
            cond = "白天" if e["time"] == "day" else "夜晚"
        outs.append(f"{pname.get(e['to'], e['to'])}({cond})" if cond else str(pname.get(e["to"], e["to"])))
    return " / ".join(outs)


wb = Workbook()

# ---------- 1. 图鉴 ----------
ws = wb.active
ws.title = "图鉴"
ws.append(["编号", "中文名", "法文名", "英文key", "属性1", "属性2", "HP", "攻击", "防御",
           "特攻", "特防", "速度", "种族值合计", "捕获率", "传说", "幻兽", "身高(m)", "体重(kg)",
           "进化", "可学招式数", "图鉴说明"])
for p in DEX:
    z = zh["pokemon"].get(str(p["id"]), [p["name"], "", ""])
    st = p["stats"]
    t = p["types"]
    ws.append([p["id"], z[0], p["name"], p["key"], TYPES_ZH.get(t[0], t[0]),
               TYPES_ZH.get(t[1], t[1]) if len(t) > 1 else "",
               st["hp"], st["atk"], st["def"], st["spa"], st["spd"], st["spe"], sum(st.values()),
               p["captureRate"], "是" if p.get("legendary") else "", "是" if p.get("mythical") else "",
               p.get("height"), p.get("weight"), evo_text(p["id"]), len(p.get("learn", [])),
               z[2] if len(z) > 2 else ""])
style_sheet(ws, [6, 12, 16, 14, 8, 8, 6, 6, 6, 6, 6, 6, 10, 8, 6, 6, 8, 9, 26, 9, 60],
            wrap_cols=(19, 21))
for row in ws.iter_rows(min_row=2, min_col=7, max_col=13):
    for c in row:
        c.alignment = Alignment(horizontal="center", vertical="top")

# ---------- 2. 关卡总览 ----------
ws = wb.create_sheet("关卡总览")
ws.append(["地区", "全序号", "区内序号", "章节名(法)", "路线", "等级带", "首领等级",
           "等级上限", "道馆/场地", "徽章", "馆主/首领", "属性", "队伍(精灵/等级)", "联盟"])
for c in CHS:
    g = c.get("gym") or {}
    team = ", ".join(f"{pname.get(t[0], t[0])} {t[1]}" for t in (g.get("team") or []))
    ws.append([REGION_ZH.get(c["region"], c["region"]), c["idx"], c["inRegion"], c["name"], c["route"],
               f"{c['band'][0]}-{c['band'][1]}" if c.get("band") else "",
               c.get("ace"), c.get("cap"), g.get("name", ""), g.get("badge") or "",
               g.get("leader", ""), TYPES_ZH.get(g.get("type"), g.get("type") or ""),
               team, "是" if c.get("league") else ""])
style_sheet(ws, [8, 7, 8, 28, 30, 9, 9, 9, 22, 10, 14, 9, 40, 6], wrap_cols=(13,))

# ---------- 3. 关卡明细 ----------
ws = wb.create_sheet("关卡明细")
ws.append(["全序号", "地区", "章节名(法)", "步骤", "类型", "地点", "等级", "野生数",
           "训练家数", "首领/馆主", "徽章", "队伍/对象", "备注"])
for s in STEPS:
    extra = []
    if s.get("gift"):
        g = s["gift"]
        extra.append("赠送 " + "/".join(f"{pname.get(x, x)}" for x in g.get("choices", [])) + f" Lv.{g.get('level', '')}")
    if s.get("team"):
        extra.append("队伍 " + ", ".join(f"{pname.get(t[0], t[0])} {t[1]}" for t in s["team"]))
    if s.get("item"):
        extra.append("道具 " + str(zh["items"].get(s["item"], ITEMS.get(s["item"], s["item"]))))
    if s.get("text"):
        extra.append(s["text"])
    ws.append([s["chapter"], REGION_ZH.get(s["region"], s["region"]), s["chapterName"], s["pos"],
               KIND_ZH.get(s["kind"], s["kind"]), s["name"],
               f"{s['lv'][0]}-{s['lv'][1]}" if s.get("lv") else "",
               s.get("wild"), s.get("trainers"), s.get("leader") or "", s.get("badge") or "",
               "", " | ".join(extra)])
style_sheet(ws, [7, 7, 26, 6, 7, 24, 9, 7, 8, 14, 9, 4, 60], wrap_cols=(13,))

# ---------- 4. 遇敌表 ----------
ws = wb.create_sheet("遇敌表")
ws.append(["区域ID", "地点", "精灵编号", "中文名", "最低等级", "最高等级", "出现率%", "方式"])
area_name = {}
for s in STEPS:
    for a in s.get("areas") or []:
        area_name.setdefault(a, s["name"])


def pretty(area):
    bits = [b for b in area.split("-") if b not in ("area", "1f", "b1f")]
    return " ".join(b.capitalize() for b in bits)


n_enc = 0
for area, entries in ENC.items():
    label = area_name.get(area) or pretty(area)
    for e in entries:
        sid, lo, hi, rate, how = (list(e) + [""] * 5)[:5]
        ws.append([area, label, sid, pname.get(sid, sid), lo, hi, rate,
                   METHOD_ZH.get(how, how)])
        n_enc += 1
style_sheet(ws, [34, 22, 9, 12, 9, 9, 9, 12])

# ---------- 5. 招式 ----------
ws = wb.create_sheet("招式")
ws.append(["招式key", "中文名", "法文名", "属性", "类别", "威力", "命中"])
for k, v in MOVES.items():
    ws.append([k, mname.get(k, ""), v.get("name", ""), TYPES_ZH.get(v.get("type"), v.get("type")),
               CAT_ZH.get(v.get("cat"), v.get("cat")), v.get("power", ""), v.get("acc", "")])
style_sheet(ws, [18, 14, 18, 9, 8, 8, 8])

# ---------- 6. 属性相克 ----------
ws = wb.create_sheet("属性相克")
types = [t for t in TYPES_ZH if t in CHART]
ws.append(["攻\\防"] + [TYPES_ZH[t] for t in types])
for atk in types:
    row = [TYPES_ZH[atk]]
    for dfn in types:
        m = CHART.get(atk, {}).get(dfn, 1)
        row.append("" if m == 1 else ("×" + str(m).replace("0.5", "½")))
    ws.append(row)
style_sheet(ws, [10] + [7] * len(types))

# ---------- 7. 说明 ----------
ws = wb.create_sheet("说明")
ws.append(["项目", "内容"])
for a, b in [
    ("数据来源", "https://pokecatch-online.app/ （页面只加载 boot.js，游戏逻辑与全部数据都在 app.<hash>.js 这一个 bundle 里）"),
    ("构建版本", "window.BUILD = 53e07250b5"),
    ("提取时间", "2026-12-11"),
    ("提取方式", "下载 bundle → 括号/字符串/模板字符串安全匹配取出数据表字面量 → 求值 → 与中文语言包 lang-zh-Hans 合并"),
    ("图鉴", f"{len(DEX)} 只：属性、六维种族值、捕获率、身高体重、进化链、可学招式数、中文图鉴说明"),
    ("关卡总览", f"{len(CHS)} 章：6 地区（关都/城都/丰缘/神奥/合众/卡洛斯），含各章等级带、首领等级、等级上限、道馆徽章与队伍"),
    ("关卡明细", f"{len(STEPS)} 步：路线/城镇/道馆/定点/对战逐条展开，路线步标出该段等级带"),
    ("等级带算法", "复刻游戏内 STORY.bandOf：章内 [上一章首领等级, 本章首领等级-1]；路线步再用 routeBand 在章内插值；league 章为四天王/冠军"),
    ("遇敌表", f"{n_enc} 条：区域 → 精灵、等级区间、出现率、获取方式"),
    ("招式", f"{len(MOVES)} 个：属性、物理/特殊/变化、威力、命中"),
    ("属性相克", "横轴为防守方属性，空白=×1"),
    ("注意", "游戏内等级是“等级带”，野生实际等级 = 带内取值 + 玩家进度偏移；道馆/首领为固定队伍等级"),
]:
    ws.append([a, b])
style_sheet(ws, [14, 110], wrap_cols=(2,))

out = os.path.join(BASE, "pokecatch_data.xlsx")
wb.save(out)
print("saved", out)
print("sheets:", wb.sheetnames)
print("rows: dex", len(DEX), "chapters", len(CHS), "steps", len(STEPS), "enc", n_enc, "moves", len(MOVES))
