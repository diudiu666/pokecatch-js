# -*- coding: utf-8 -*-
"""Rebuild the Kanto strategy sheet and localize Kanto names (French -> Chinese)."""
import json, re
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

XLSX = r"D:\workspaces\pokecatch\pokecatch_data.xlsx"
kanto = json.load(open(r"D:\workspaces\pokecatch\kanto3.json", encoding="utf-8"))

TYPES_ZH = {"normal": "一般", "fire": "火", "water": "水", "electric": "电", "grass": "草",
            "ice": "冰", "fighting": "格斗", "poison": "毒", "ground": "地面", "flying": "飞行",
            "psychic": "超能力", "bug": "虫", "rock": "岩石", "ghost": "幽灵", "dragon": "龙",
            "dark": "恶", "steel": "钢", "fairy": "妖精"}
PLACES = {
    "Labo du Prof. Chen": "大木博士研究所", "Jadielle": "常磐市", "Forêt de Jade": "常磐森林",
    "Argenta": "尼比市", "Musée d'Argenta": "尼比博物馆", "Arène d'Argenta": "尼比道馆",
    "Centre Pokémon (Route 4)": "宝可梦中心（4 号道路）", "Mont Sélénite": "月见山",
    "Azuria": "华蓝市", "Pont Pépite": "黄金桥", "Arène d'Azuria": "华蓝道馆",
    "Carmin sur Mer": "枯叶市", "Océane": "圣安奴号", "Grotte Taupiqueur": "地鼠洞",
    "Arène de Carmin": "枯叶道馆", "Grotte": "岩山隧道", "Lavanville": "紫苑镇",
    "Céladopole": "玉虹市", "Manoir Céladon": "玉虹大厦", "Arène de Céladopole": "玉虹道馆",
    "Tour Pokémon": "宝可梦塔", "Parmanie": "浅红市", "Parc Safari": "狩猎地带",
    "Arène de Parmanie": "浅红道馆", "Piste Cyclable": "自行车道", "Repaire Rocket": "火箭队基地",
    "Routes 7-8": "7-8 号道路", "Safrania": "金黄市", "Dojo de Safrania": "金黄道场",
    "Sylphe SARL": "西尔佛公司", "Sylphe SARL 7e": "西尔佛公司 7 楼",
    "Arène de Safrania": "金黄道馆", "Routes 19-20": "19-20 号道路", "Centrale": "无人发电厂",
    "Îles Écume": "双子岛", "Cramois'Île": "红莲岛", "Labo de Cramois'Île": "红莲岛研究所",
    "Manoir Pokémon": "宝可梦屋", "Arène de Cramois'Île": "红莲道馆",
    "Bourg Palette": "真新镇", "Arène de Jadielle": "常磐道馆", "Route Victoire": "冠军之路",
    "Plateau Indigo": "石英高原", "Salle": "联盟房间", "Salle 4": "第 4 房间",
    "Route 12-13": "12-13 号道路", "Route 14-15": "14-15 号道路",
    # fallback labels derived from encounter-area ids
    "Cerulean Cave": "华蓝洞窟", "Cerulean Cave 2f": "华蓝洞窟 2F",
    "Celadon City Prize Corner": "玉虹市游戏城", "Pallet Town": "真新镇",
    "Cerulean City": "华蓝市", "Cinnabar Island": "红莲岛",
    "Cinnabar Island Cinnabar Lab": "红莲岛研究所", "Vermilion City": "枯叶市",
    "Celadon City": "玉虹市", "Fuchsia City": "浅红市",
    "Vermilion City Ss Anne Dock": "枯叶市圣安奴号码头", "Viridian City": "常磐市",
    "Saffron City Fighting Dojo": "金黄市格斗道场", "Celadon City Celadon Mansion": "玉虹大厦",
    "Kanto Route 2 North Towards Pewter City": "2 号道路（北·通往尼比市）",
    "Kanto Route 3 Pokemon Center": "3 号道路宝可梦中心",
    "Kanto Route 4 Pokemon Center": "4 号道路宝可梦中心",
    "Kanto Underground Path": "地下通道",
}
CHAPTERS = {
    "Badge Roche": "灰色徽章", "Badge Cascade": "蓝色徽章", "Badge Foudre": "橙色徽章",
    "Badge Prisme": "彩虹徽章", "Badge Âme": "粉红徽章", "Badge Marais": "金色徽章",
    "Badge Volcan": "深红徽章", "Badge Terre": "绿色徽章", "Route Victoire": "冠军之路",
    "Conseil 4 : Olga": "四天王·科拿", "Conseil 4 : Aldo": "四天王·希巴",
    "Conseil 4 : Agatha": "四天王·菊子", "Conseil 4 : Peter": "四天王·渡",
    "Maître de la Ligue": "联盟冠军",
}
LEADERS = {"Pierre": "小刚", "Ondine": "小霞", "Major Bob": "马志士", "Erika": "莉佳",
           "Koga": "阿桔", "Morgane": "娜姿", "Auguste": "夏伯", "Giovanni": "坂木",
           "Olga": "科拿", "Aldo": "希巴", "Agatha": "菊子", "Peter": "渡", "Blue": "小茂"}
BADGES = {"Roche": "灰色徽章", "Cascade": "蓝色徽章", "Foudre": "橙色徽章", "Prisme": "彩虹徽章",
          "Âme": "粉红徽章", "Marais": "金色徽章", "Volcan": "深红徽章", "Terre": "绿色徽章",
          "Maître": "冠军"}


def place(fr):
    if not fr:
        return ""
    if fr in PLACES:
        return PLACES[fr]
    m = re.fullmatch(r"Route (\d+)", fr)
    if m:
        return f"{m.group(1)} 号道路"
    m = re.fullmatch(r"Routes (\d+)-(\d+)", fr)
    if m:
        return f"{m.group(1)}-{m.group(2)} 号道路"
    for pat in (r"Arène de (.+)", r"Arène d'(.+)"):
        m = re.fullmatch(pat, fr)
        if m:
            return PLACES.get(m.group(1), m.group(1)) + "道馆"
    return fr


HDR = PatternFill("solid", fgColor="1F3A5F")
THIN = Side(style="thin", color="D6DCE5")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


def head(cell, text):
    cell.value = text
    cell.fill, cell.font = HDR, Font(color="FFFFFF", bold=True, size=10)
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    cell.border = BORDER


wb = load_workbook(XLSX)

# ---------- 关都攻略 (fully Chinese, French kept in brackets) ----------
if "关都攻略" in wb.sheetnames:
    del wb["关都攻略"]
ws = wb.create_sheet("关都攻略", 1)
for i, h in enumerate(["序号", "章节(中)", "场馆(中)", "馆主(中)", "徽章(中)", "等级上限",
                       "对方队伍(等级·属性)", "主要弱点", "推荐上阵(本系克制)", "怎么用"], start=1):
    head(ws.cell(1, i), h)
ws.row_dimensions[1].height = 30
for c in kanto:
    team = ", ".join(f"{t['name']} {t['lv']}({'/'.join(TYPES_ZH.get(x, x) for x in t['types'])})"
                     for t in c["team"])
    weak = " / ".join(f"{TYPES_ZH.get(a['t'], a['t'])}（{a['weak']}只）" for a in c["attack"][:3])
    picks = " ".join(f"{x['name']}{'★' if x.get('legend') else ''}({TYPES_ZH.get(x['atkType'], x['atkType'])})"
                     for x in c["top"][:4])
    ws.append([c["chapter"], f"{CHAPTERS.get(c['name'], c['name'])}（{c['name']}）",
               place(c["place"]), f"{LEADERS.get(c['boss'], c['boss'])}（{c['boss']}）",
               BADGES.get(c["badge"], c["badge"] or ""), c["cap"], team, weak, picks,
               f"练到 Lv.{c['cap']}，优先带本系克制招式"])
for row in ws.iter_rows(min_row=2):
    for cell in row:
        cell.border = BORDER
        cell.alignment = Alignment(vertical="top", wrap_text=cell.column in (7, 8, 9))
for i, w in enumerate([6, 26, 14, 16, 12, 9, 44, 24, 34, 24], start=1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = "A2"
ws.auto_filter.ref = ws.dimensions

# ---------- 关卡总览: add Chinese columns ----------
ws = wb["关卡总览"]
base = ws.max_column
for i, h in enumerate(["章节名(中)", "场馆(中)", "馆主(中)"], start=1):
    head(ws.cell(1, base + i), h)
for r in range(2, ws.max_row + 1):
    if ws.cell(r, 1).value != "关都":
        continue
    ws.cell(r, base + 1).value = CHAPTERS.get(ws.cell(r, 4).value, ws.cell(r, 4).value)
    ws.cell(r, base + 2).value = place(ws.cell(r, 9).value)
    led = ws.cell(r, 11).value
    ws.cell(r, base + 3).value = LEADERS.get(led, led) if led else ""
for i, w in enumerate([26, 20, 16], start=1):
    ws.column_dimensions[get_column_letter(base + i)].width = w

# ---------- 关卡明细: Chinese place column ----------
ws = wb["关卡明细"]
base = ws.max_column
head(ws.cell(1, base + 1), "地点(中)")
for r in range(2, ws.max_row + 1):
    if ws.cell(r, 2).value != "关都":
        continue
    ws.cell(r, base + 1).value = place(ws.cell(r, 6).value)
ws.column_dimensions[get_column_letter(base + 1)].width = 26

# ---------- 遇敌表: Chinese locations ----------
ws = wb["遇敌表"]
ws.cell(1, 2).value = "地点"
cnt = 0
for r in range(2, ws.max_row + 1):
    fr = ws.cell(r, 2).value
    zh = place(fr)
    if zh != fr:
        ws.cell(r, 2).value = zh
        cnt += 1

# ---------- 说明: note ----------
ws = wb["说明"]
ws.append(["中文对照", "关都部分已全部中文化：章节名按官方徽章名（如 Badge Roche→灰色徽章），"
                       "馆主用官译（Pierre→小刚），地点用官译（Argenta→尼比市）；其他地区保留游戏原文法文，"
                       "游戏语言包里本来也没有翻译这些专有名词"])
for cell in ws[ws.max_row]:
    cell.border = BORDER
    cell.alignment = Alignment(vertical="top", wrap_text=cell.column == 2)

wb.save(XLSX)
print("localized 遇敌表 rows:", cnt)
print("sheets:", wb.sheetnames)
