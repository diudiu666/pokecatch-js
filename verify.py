# -*- coding: utf-8 -*-
from openpyxl import load_workbook
p = r"D:\workspaces\pokecatch\pokecatch_data.xlsx"
wb = load_workbook(p)
print("sheets:", wb.sheetnames)
for ws in wb.worksheets:
    print(f"{ws.title:8s} rows={ws.max_row:5d} cols={ws.max_column:3d} freeze={ws.freeze_panes} filter={ws.auto_filter.ref}")

ws = wb["图鉴"]
print("\n[图鉴] header:", [c.value for c in ws[1]])
for r in (2, 3, 152):
    print([c.value for c in ws[r]][:14], "...", ws.cell(r, 19).value, "|", str(ws.cell(r, 21).value)[:30])

ws = wb["关卡总览"]
print("\n[关卡总览] header:", [c.value for c in ws[1]])
for r in range(2, 6):
    print([ws.cell(r, c).value for c in range(1, 15)])

ws = wb["关卡明细"]
print("\n[关卡明细] header:", [c.value for c in ws[1]])
for r in range(2, 5):
    print([ws.cell(r, c).value for c in range(1, 14)])

ws = wb["遇敌表"]
print("\n[遇敌表] header:", [c.value for c in ws[1]])
for r in range(2, 5):
    print([ws.cell(r, c).value for c in range(1, 9)])

ws = wb["招式"]
print("\n[招式] header:", [c.value for c in ws[1]])
for r in range(2, 4):
    print([ws.cell(r, c).value for c in range(1, 8)])

ws = wb["属性相克"]
print("\n[属性相克] first rows:")
for r in range(1, 4):
    print([ws.cell(r, c).value for c in range(1, 10)])
