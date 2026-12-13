# -*- coding: utf-8 -*-
"""Append a Kanto strategy sheet to the workbook."""
import json
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

XLSX = r"D:\workspaces\pokecatch\pokecatch_data.xlsx"
kanto = json.load(open(r"D:\workspaces\pokecatch\kanto3.json", encoding="utf-8"))

TYPES_ZH = {"normal": "一般", "fire": "火", "water": "水", "electric": "电", "grass": "草",
            "ice": "冰", "fighting": "格斗", "poison": "毒", "ground": "地面", "flying": "飞行",
            "psychic": "超能力", "bug": "虫", "rock": "岩石", "ghost": "幽灵", "dragon": "龙",
            "dark": "恶", "steel": "钢", "fairy": "妖精"}

wb = load_workbook(XLSX)
if "关都攻略" in wb.sheetnames:
    del wb["关都攻略"]
ws = wb.create_sheet("关都攻略", 1)

hdr = ["章节", "场馆", "馆主", "徽章", "等级上限", "对方队伍(等级·属性)", "主要弱点",
       "推荐上阵(本系克制)", "怎么用"]
ws.append(hdr)
for c in kanto:
    team = ", ".join(
        f"{t['name']} {t['lv']}({'/'.join(TYPES_ZH.get(x, x) for x in t['types'])})" for t in c["team"])
    weak = " / ".join(f"{TYPES_ZH.get(a['t'], a['t'])}{a['weak']}只" for a in c["attack"][:3])
    picks = []
    for x in c["top"][:4]:
        tag = "★" if x.get("legend") else ""
        picks.append(f"{x['name']}{tag}({TYPES_ZH.get(x['atkType'], x['atkType'])})")
    how = f"练到 Lv.{c['cap']}；优先带本系克制招式"
    ws.append([c["chapter"], c["place"], c["boss"], c["badge"] or "", c["cap"], team, weak,
               " ".join(picks), how])

HDR_FILL = PatternFill("solid", fgColor="1F3A5F")
THIN = Side(style="thin", color="D6DCE5")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
for c in ws[1]:
    c.fill, c.font = HDR_FILL, Font(color="FFFFFF", bold=True, size=10)
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws.row_dimensions[1].height = 28
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.border = BORDER
        c.alignment = Alignment(vertical="top", wrap_text=c.column in (6, 7, 8))
for i, w in enumerate([6, 22, 14, 12, 9, 46, 22, 34, 26], start=1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = "A2"
ws.auto_filter.ref = ws.dimensions

wb.save(XLSX)
print("sheets:", wb.sheetnames)
print("kanto rows:", ws.max_row - 1)
