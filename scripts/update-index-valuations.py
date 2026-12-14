"""Refresh dated CSI snapshots with Python 3 and xlrd 2.x. Run from the repository root."""
import datetime
import json
import math
from pathlib import Path
from urllib.request import urlopen

import xlrd

BASE = "https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/indicator/"
DESTINATION = Path("src/lib/index-valuations.json")


def snapshot(code):
    url = BASE + code + "indicator.xls"
    with urlopen(url, timeout=12) as response:
        sheet = xlrd.open_workbook(file_contents=response.read()).sheet_by_index(0)
    headers = sheet.row_values(0)
    pe = headers.index("市盈率1（总股本）P/E1")
    dividend = headers.index("股息率1（总股本）D/P1")
    history = {}
    for index in range(1, sheet.nrows):
        row = sheet.row_values(index)
        if row[1] != code:
            raise ValueError("Unexpected index code")
        day = datetime.datetime.strptime(row[0], "%Y%m%d").date().isoformat()
        values = [float(row[pe]), float(row[dividend])]
        if all(math.isfinite(value) and value >= 0 for value in values) and values[0] > 0:
            history[day] = values
    dates = sorted(history)
    if len(dates) < 20:
        raise ValueError("Incomplete valuation history")
    dates = dates[-20:]
    result = dict(code=code, name=sheet.cell_value(1, 3), source=url,
                  start=dates[0], end=dates[-1], samples=len(dates))
    for column, key in enumerate(["pe", "dividendYield"]):
        values = [history[d][column] for d in dates]
        result[key] = dict(value=values[-1], percentile=100 * sum(v <= values[-1] for v in values) / len(values))
    return result


if __name__ == "__main__":
    summaries = [snapshot(code) for code in ["000922", "000300", "000905"]]
    DESTINATION.write_text(json.dumps(summaries, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
