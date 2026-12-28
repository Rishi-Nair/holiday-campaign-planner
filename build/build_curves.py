"""Work out the planner's two measured demand curves from ONS retail sales.

Reads the ONS pounds data (sheet ValNSAW: average weekly sales, not seasonally adjusted) and
prints weekly sales in September to December compared with the February to September average,
averaged over 2022 to 2025. The numbers are copied into MONTH_LEVEL in js/plan.js.

Run:  python build/build_curves.py path/to/poundsdata.xlsx
"""
import sys

import pandas as pd

COLUMNS = {"online": "Non-store retailing", "nonfood": "Total predominantly non-food stores"}


def main(path):
    raw = pd.read_excel(path, sheet_name="ValNSAW", header=None)
    head = next(i for i, v in enumerate(raw[1]) if str(v).startswith("Time Period"))
    names = [str(v).strip() for v in raw.iloc[head]]
    body = raw.iloc[head + 1:]
    body = body[body[1].astype(str).str.match(r"^\d{4}\s?[A-Z]{3}$")]
    when = pd.to_datetime(body[1].str.replace(" ", ""), format="%Y%b")
    for key, label in COLUMNS.items():
        col = next(i for i, n in enumerate(names) if n.startswith(label))
        t = pd.DataFrame({"v": pd.to_numeric(body[col]), "y": when.dt.year, "m": when.dt.month}).pivot(index="y", columns="m", values="v")
        level = t.div(t[list(range(2, 10))].mean(axis=1), axis=0).loc[2022:2025, [9, 10, 11, 12]].mean()
        print(key, [round(float(v), 3) for v in level])


if __name__ == "__main__":
    main(sys.argv[1])
