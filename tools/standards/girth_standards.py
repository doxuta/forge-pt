"""Derives Forge's girth standards (packages/engine/src/standards.ts) from public survey data.

For each tape site, the girth of lean men (waist under half the height) as a straight line in
height and a frame bone, with the quarter points of what is left over: a man's standard range is
the middle half of lean men of his height and frame.

  upper body (neck, shoulder, chest, arm): height + wrist     ANSUR II men (US Army, 2012)
  lower body (hip, calf):                  height + ankle     ANSUR II men
  thigh:                                   height             NHANES 1999-2006 men aged 18-45
    (ANSUR tapes the thigh at the buttock fold and above the knee, never at mid-thigh as Forge and
    NHANES do)
  forearm: none (ANSUR's is taken flexed with a fist, Forge's hanging with an open hand)

Usage: python girth_standards.py <ANSUR_II_MALE_Public.csv> <dir with NHANES BMX*.xpt, DEMO*.xpt>
Sources: https://www.openlab.psu.edu/ansur2/ (public domain), https://wwwn.cdc.gov/nchs/nhanes/
(public domain). Run with the pipeline's venv (numpy, pandas).
"""
import csv
import json
import sys

import numpy as np
import pandas as pd

ANSUR, NHANES = sys.argv[1], sys.argv[2]
LEAN_WHTR = 0.5
QUARTERS = (25, 75)


def line(predictors, y):
    """OLS of y on the predictors: coefficients (constant first), residual quarter points, R2."""
    x = np.column_stack([np.ones(len(y)), *predictors])
    b, *_ = np.linalg.lstsq(x, y, rcond=None)
    res = y - x @ b
    lo, hi = np.percentile(res, QUARTERS)
    return dict(
        b=[round(float(v), 4) for v in b],
        low=round(float(lo), 2),
        high=round(float(hi), 2),
        r2=round(float(1 - res.var() / y.var()), 2),
        n=int(len(y)),
    ), res


rows = list(csv.DictReader(open(ANSUR, encoding="latin-1")))
col = lambda k: np.array([float(r[k]) for r in rows]) / 10  # mm to cm
height, wrist, ankle = col("stature"), col("wristcircumference"), col("anklecircumference")
lean = col("waistcircumference") / height < LEAN_WHTR
out = {}
for site, column, frame in (
    ("neck", "neckcircumference", wrist),
    ("shoulder", "shouldercircumference", wrist),
    ("chest", "chestcircumference", wrist),
    ("arm", "bicepscircumferenceflexed", wrist),
    ("hip", "buttockcircumference", ankle),
    ("calf", "calfcircumference", ankle),
):
    y = col(column)[lean]
    fit, res = line([height[lean], frame[lean]], y)
    # How the line holds at the small-frame end, where the owner's wrist (15 cm) sits.
    small = frame[lean] <= np.percentile(frame[lean], 10)
    fit["smallFrameBias"] = round(float(res[small].mean()), 2)
    out[site] = fit

frames = []
for b, d in (("BMX", "DEMO"), ("BMX_B", "DEMO_B"), ("BMX_C", "DEMO_C"), ("BMX_D", "DEMO_D")):
    body = pd.read_sas(f"{NHANES}/{b}.xpt", format="xport")
    demo = pd.read_sas(f"{NHANES}/{d}.xpt", format="xport")[["SEQN", "RIAGENDR", "RIDAGEYR"]]
    frames.append(body.merge(demo, on="SEQN"))
men = pd.concat(frames)
men = men[(men.RIAGENDR == 1) & (men.RIDAGEYR >= 18) & (men.RIDAGEYR <= 45)]
men = men.dropna(subset=["BMXHT", "BMXWAIST", "BMXTHICR"])
men = men[men.BMXWAIST / men.BMXHT < LEAN_WHTR]
out["thigh"], _ = line([men.BMXHT.values], men.BMXTHICR.values)

print(json.dumps(out, indent=1))
