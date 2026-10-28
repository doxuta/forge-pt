# Forge Phần 2: formula sheet for targets, weigh-ins, the weekly controller and the projection

- Date: 2026-10-28. Read-only extraction plus design, written for the Part 2 plan and its tests.
- Inputs:
  - the owner-approved brief, `scratchpad/part2-design-brief.md`;
  - the spec, `docs/superpowers/specs/2026-10-28-forge-design.md`;
  - research `docs/research/02-thuat-toan-dua-tren-bang-chung.md`, plus `docs/research/raw/nutrition-science.md` and `docs/research/03-du-lieu-va-ma-nguon-mo.md` ref 67;
  - the code at worktree HEAD `b7538e8`.
- **Authority order:**
  1. The owner-approved brief. It records the "đề xuất" the user told us to build.
  2. The spec, which binds wherever the brief is silent.
  3. The research, which fills gaps and supplies numbers.

  Every place where the brief overrides the spec is listed in §4. The docs task must amend the spec there.
- Every worked number below was computed with `node -e` (no files written). Each one is pinnable at the precision shown. Research reference numbers are written [n] and refer to the reference list of research 02.

---

## 0. Conventions and constants (one place)

**Units**

| Quantity | Unit |
|---|---|
| Body weight | kg |
| Height, waist | cm (Henry uses metres) |
| Energy | kcal/day |
| Slope | kg/day |
| Rate r | %BW per week, signed: lose < 0, gain > 0 |

**Dates**
- All dates are **local dates in Asia/Ho_Chi_Minh** (+07, no DST).
- The week starts Monday 00:00 +07. Use the existing `weekStartLocal(at)` in `packages/engine/src/time.ts`.
- Day index `t` = whole days since the window start.

| Constant | Value | Source |
|---|---|---|
| `RHO` | 7,700 kcal/kg, same for gain and loss | research A4/A5 §1.4–1.5; spec §8.1 |
| `ALPHA` (EMA) | 0.10 | research A3 §1.3; spec §8.1 |
| `G` (controller gain) | 0.4 | derived §5.6 (heuristic) |
| `STEP_MAX` | ±150 kcal per weekly adjustment | spec §7.7, §8.1; brief |
| `MIN_STEP` (dead band) | 50 kcal | heuristic §5.8 |
| `WINDOW_MAX` | 28 days | research A4 |
| `MIN_SPAN` | 14 calendar days between first and last weigh-in in the window, inclusive | spec §8.1; research A4 |
| `MIN_LAST7` | ≥ 4 accepted weigh-ins in the 7 days before the evaluation Monday | brief; spec §7.6, §8.1 |
| `MIN_IN_WINDOW` | ≥ 8 accepted weigh-ins in the window (4/week × 2 weeks) | spec §8.1 |
| `GAP_RESTART` | consecutive weigh-ins more than 7 days apart restart the window | research A4 |
| `TRANSITION` | 7 days after a large change (glycogen water) | research A4 |
| `LARGE_CHANGE` | \|ΔT\| > 300 kcal/day, every goal or rate change, and the first activation | research A4; brief |
| `PAL_MIN` / `PAL_MAX` | 1.4 / 2.4 (brief). **The spec says 2.1**: owner decision C2 | research A2; spec §8.1 |
| `FLOOR` | 1,500 kcal (male) / 1,200 kcal (female) | spec §8.1, §8.7; research A9 |
| `DEFICIT_CAP` | min(0.25·E, 750) kcal; ≤ 500 when lean or goal ≠ lose; ≤ 2.75·W when `deficitCapMild` | research A5(b); spec §8.1; C11 |
| `SURPLUS_CAP` | 0.20·E (owner decision C8) | research A5(c); brief |
| Loss-rate cap | 1.0 %/wk; 0.7 when lean; 0.25 when `deficitCapMild` | spec §8.1; research A6; C11 |
| Gain-rate cap | 0.5 %/wk; 0.25 when level = advanced | research A6 |
| Outlier rule | \|W − ref\| > max(2.5 kg, 0.03·ref) | research A3; spec §8.1 |
| Weight hard range | 30–250 kg | research A3 (`parseKg` alone allows (0, 500]) |
| `WATER_BAND` | 1.0 kg | [8][32], heuristic |
| `RATE_SD` | 0.16 kg/week = 180/7,700 × 7 | Hall & Chow [8] |
| `HORIZON_MAX` | 12 weeks | §7 |

**Rounding**
- E (maintenance belief) is an integer kcal: `Math.round`.
- The target T is a multiple of 10: `Math.round(x/10)*10`. It is applied **once, after all clamps**.
  - A cap may therefore be exceeded by ≤ 5 kcal.
  - Floors are multiples of 100, so they hold exactly.
- Macros are integer grams.
- Displayed kg has 1 decimal, through the existing `formatNumberVi` (decimal comma).

---

## 1. Extracted facts (exact, with citations as written in the docs)

### 1.1 Spec

**§6, owner decisions relevant to Part 2**
- #2: three goals: tăng cân, giảm cân, thể trạng đẹp ("giảm mỡ và lên cơ cùng lúc").
- #4: no body photos. Progress is tracked by **cân nặng, vòng eo và sức tập**.
- #6: gym 4–5 sessions/week, ~60 min.
- #7: mostly eats out.
- #8: the "nhẹ quá" defences.
- #10: no deadline; ship part by part.
- #12: the differentiators include "check-in tuần tự điều chỉnh" and "Vì sao?".

**§7.2 Hôm nay**
- "Thẻ ăn: calo và đạm còn lại trong ngày, nút ghi món".
- Morning check-in reminder.
- The Part 3 cards (context, outdoor plan) are listed too.

**§7.6 Morning check-in**
- Sleep, 1–5 scales, alcohol.
- "Cân nặng buổi sáng là tùy chọn, khuyến khích ít nhất 4 ngày mỗi tuần."

**§7.7 Weekly check-in (Sunday evening, [Claude])**
- Shows "Cân nặng theo xu hướng, vòng eo, calo trung bình và mức tuân thủ, TDEE ước tính."
- The engine computes calories (**tối đa ±150 kcal**), per-muscle volume and deload if due.
- Changes apply automatically from the start of the new week and show with "Hoàn tác". Skipping the check-in still applies them, and the step works without 9router.
- Training summary: volume vs band, e1RM trend, stalled lifts.
- AI writes only the commentary.

**§8.1 Dinh dưỡng (all bullets)**
- **RMR:** Mifflin-St Jeor is the default. Also show the Mifflin/Henry/Ganpule band. Katch-McArdle or Cunningham only with a reliable FFM.
- **TDEE ban đầu:** RMR × PAL. "PAL từ 1.4 đến 2.1 tùy công việc và số giờ tập."
- **TDEE thích nghi:**
  - Needs ≥ 14 days of data, with each week ≥ 4 weigh-ins **and ≥ 4 food-log days**.
  - Uses ρ = 7,700.
  - Labelled "đang hiệu chỉnh" until there is enough data.
- **Xu hướng cân:**
  - EMA α ≈ 0.1, "chỉ dùng để hiển thị".
  - Readings off by more than max(2,5 kg; 3%) from the trend are excluded unless confirmed.
- **Tốc độ:**
  - Lose: default 0.5 %/wk, cap 1.0. Lean or muscle-keeping: ≤ 0.7 and deficit ≤ 500 kcal/day.
  - Gain: 0.25 %/wk with a 5–10 % surplus.
  - Recomp: maintenance, protein ≥ 1.6 g/kg.
- **Đạm:**
  - Resistance training at maintenance or surplus: 1.6 g/kg (max 2.2).
  - Deficit: 2.0. Lean in deficit: 2.4.
  - Split over ≥ 3–4 meals, ~0.4 g/kg each.
- **Béo/tinh bột/xơ/rượu:** fat = max(20 % E; 0.5 g/kg), default 27 %; carbs are the rest; fibre 14 g/1,000 kcal; alcohol 7 kcal/g.
- **Giới hạn điều chỉnh:** ±150 kcal/week.
- **Sàn:** 1,200 (female) / 1,500 (male), with a warning when energy availability is low.
- **Chỉ số cơ thể:** BMI with Bộ Y tế 2022 cut-offs 18,5 / 23 / 25; WHtR < 0,5; %BF only as a range (Navy + RFM).
- **Never add Apple activity kcal.**

**§8.5**
- "Như mục 7.7."
- Weight-plateau detection uses the 21-day trend slope, **only when food is logged on ≥ 80 % of days**.
- No plateau alert after Tết, weddings or drinking.

**§8.7 An toàn**
- Adults only; ACSM 2015 screening; self-attested doctor clearance is logged.
- Pregnancy/breastfeeding: no deficit target.
- Insulin/sulfonylurea: no deficit beyond mild without the doctor's confirmation.
- Kidney disease: no high-protein level.
- SCOFF is optional and can suggest "chế độ ẩn số".
- Floors as in §8.1.
- 115 emergency stop; no diagnosis or drug advice.
- **No red "vượt calo"; every number-heavy screen has a hide-numbers button.**

**§14**
- Phần 2 was food (nutrition engine, ~200 dishes, logging…) plus "cân nặng, vòng eo và xu hướng".
- Phần 4 had the weekly check-in (TDEE thích nghi, chỉnh calo, chững, AI comment).
- The brief replaces Phần 2 and pulls the weight-trend calorie adjustment forward from Phần 4.

**Also relevant**
- §11: "Biểu đồ dùng Recharts". The brief overrides this: inline SVG, no new deps.
- §12: lists `body_measurements` and `checkins_weekly`.
- §15: "Ghi món ≥ 4 ngày/tuần" as a success metric.

### 1.2 Research 02

**§1 preamble, equation error**
- "SD ≈ 500" in Hall & Chow 2011 is the DLW TEE spread within a ±5 kg band (n = 1,399), **not** the equation error.
- The IOM equation's CI95 for baseline intake is > 450 kcal/day (SD ≈ 230+) [8].
- IAEA DLW (n = 6,497) has 95 % prediction limits `0.7466·pTEE − 1.54 MJ` to `1.3395·pTEE + 2.77 MJ`, about −970/+1,470 kcal at 2,400 [9].
- The prior SD is set to 500 as a conservative heuristic.

**§1.1 RMR**

| Equation | Formula (W kg, H cm, A years) | Role and evidence |
|---|---|---|
| Mifflin [10][11] | Short: `10W + 6.25H − 5A + 5` (male), `… − 161` (female). Full: `9.99W + 6.25H − 4.92A + 166·sex − 161` (sex = 1 male). FFM form `19.7·FFM + 413` (R² 0.64) | Default for untrained users; strong |
| Henry/Oxford [12][13] | MJ/day × 239.006, **H in m**. Male 18–30: `0.0600W + 1.31H + 0.473`; 30–60: `0.0476W + 2.26H − 0.574`; >60: `0.0478W + 2.26H − 1.070`. Female 18–30: `0.0433W + 2.57H − 1.180`; 30–60: `0.0342W + 2.10H − 0.0486`; >60: `0.0356W + 1.76H + 0.0448` | Cross-check, edge of the band; moderate |
| Ganpule [14] | `(0.0481W + 0.0234H − 0.0138A − c) × 1000/4.186`; c = 0.4235 (male), **0.9708** (female) | East-Asian cross-check; moderate |
| ten Haaf [15] | kJ: `49.940W + 2459.053·H_m − 34.014A + 799.257·sex + 122.502`, then ÷4.184 | Research default for trained users without FFM; ~+16–18 % in small untrained people (inferred) |
| Cunningham 1980 [16] | `500 + 22·LBM` (1991: `370 + 21.6·FFM`) | Trained users with FFM |

- **Vietnamese context**
  - Nhung 2005 [21] (n = 188, indirect calorimetry): measured RMR is 7.4–13.5 % below FAO/WHO/UNU 1985. Means are 25.7/23.1 kcal/kg (male/female, 18–29) and 24.3/22.0 (30–60). The group order is inferred.
  - No study validates Mifflin, Henry or Ganpule directly in Vietnamese.
  - The inferred group-mean check gives Mifflin +3.5/+5.0 %, Henry +0.5/+5.4 %, Ganpule −2.9/−0.3 %, Schofield +7.7/+8.2 %, ten Haaf +16/+18 %.
- **Coefficient traps:** Ganpule female 0.9708; ten Haaf in kJ (÷4.184); Henry in MJ (×239.006); Cunningham 1980 ≠ 1991.
- **Recompute** when the trend weight moves ≥ 1 kg, monthly, and on the birthday.

**§1.2 A2: TDEE0**

| PAL_base | Description |
|---|---|
| 1.4 | Rất ít vận động |
| 1.5 | Văn phòng, ít đi lại |
| 1.65 | Ngồi làm việc nhưng có đi lại, có chút vận động giải trí |
| 1.85 | Đứng/đi lại khi làm, hoặc vận động giải trí hằng ngày |
| 2.1 | Lao động rất nặng hoặc tập thể thao hằng ngày |

- `PAL = clamp(PAL_base + 0.025·h_moderate + 0.05·h_strenuous, 1.4, 2.4)`, with h in hours/week.
  - The raw notes say h_moderate is "weekly hours of moderate leisure activity".
- `TDEE0 = RMR × PAL`; prior SD 500.
- Never use 1.2. Watch minutes may fill h; watch kcal never.
- Basis:
  - FAO/WHO/UNU 2004 bands: 1.40–1.69 sedentary/light, 1.70–1.99 active, 2.00–2.40 vigorous; above 2.40 is hard to sustain [27].
  - Black 1996: common PAL 1.60 (1.55–1.65).
  - NNR 2023 [13]: 1.4 ≈ 15th percentile, 1.6 typical; +0.025 per weekly hour moderate, +0.05 per weekly hour vigorous; individual error ≥ 2 MJ.
- Evidence: moderate.

**§1.3 A3: weight trend**
- **Protocol:** morning, after the toilet, before eating.
- **Outlier:** `|W − trend| > max(2.5 kg, 3 %·BW)` unless confirmed; reject outside 30–250 kg.
- **Missing days:** linear interpolation; "giữ phẳng sau lần cân cuối".
- **Init:** `trend₀` = mean of the first 3 weigh-ins.
- **EMA:** `trend_d = trend_{d−1} + α(x_d − trend_{d−1})`, α = 0.10 (presets 0.05/0.10/0.20). It lags like a ~20-day SMA [29][31].
- **Displayed rate:** 7 × slope of the trend over 14 days.
- **Do not use the EMA slope for TDEE.** It reads low early, making a new user's TDEE 100–300 kcal low [31]. Regress raw weights instead.
- **Noise sources:**
  - glycogen holds 3–4 g water per g, so 1–2 kg swings at a diet start or carb refeed [32];
  - weight peaks Sunday/Monday (80 people, 4,657 weigh-ins) [33];
  - menstrual water peaks [34];
  - day-to-day noise is about 0.5 kg [8].
- Hacker's Diet is CC BY-SA: take the idea only.
- Evidence: moderate.

**§1.4 A4: adaptive TDEE (needs intake logs, so not used)**
- **Constants:** RHO 7,700; SIGMA_I 350; Q 40 kcal/day per day; MAX_STEP 150 (per update of E); OVERLAP_K 0.5.
- **Window:**
  - last min(28, available) days, ≥ 14 preferred;
  - **restart on any gap > 7 days**;
  - **Huber-robust OLS slope of RAW morning weights**;
  - σ_w = max(0.3, residual SD).
- **Transitions:** R × 4 for the **7 days after an intake change > 300 kcal/day** or carbs > 40 %.
- **Hold rules:** < 4 usable intake days in the last 7, no weigh-in in the last 7, or < 2 distinct weigh-in days.
- **Status:** initial → calibrating while √P > 200 → confident. Init E = TDEE0, P = 500².
- **Accuracy table**
  - Hall & Chow [8]: 28 daily weigh-ins, 0.5 kg noise, ρ 9,100, ε 22 → **SD(ΔEI) = 180 kcal/day (CI95 ±350)**. CI95 < 300 needs daily weighing for **more than 28 days**; a linear fit is valid for windows shorter than ~60 days.
  - Derived, slope noise only (σ 0.5, ρ 7,700): **728 / 255 / 139 / 90 kcal/day** for 7/14/21/28-day windows. This is optimistic; 7 days is useless.
  - Sanghvi 2015 [35]: individual RMSD 215 kcal/day.
  - MacroFactor (vendor): median 135 kcal after 3–4 weeks.
  - OpenMacro (simulation): RMS 115 vs 154.
- **Conditions:** weigh ≥ 4 days/week and log ≥ 4/7 days.
- **"Nếu không đạt, chuyển sang chế độ dự phòng (phương trình + huấn luyện chỉ theo xu hướng cân)."** Show "đang hiệu chỉnh" until SD ≤ 200 (usually from day 21–28).

**§1.5 A5: weekly target controller**
- **Formulas**
  - `goal_kg_per_day = r_goal × trendW/100/7`
  - `balance = RHO × goal_kg_per_day`
  - `target = E + balance`
- **Pre-compensation:** only at a goal change, `target = I0 + (E + balance − I0)/(1 − β)`, with β = 0.24 and I0 = mean intake of complete days over the last 14.
- **Clamps, in this order**
  - (a) |Δ| ≤ 200 kcal/week, except at a goal change;
  - (b) deficit ≤ min(0.25·E, 750); ≤ 500 when lean (BF % < 15 men / < 25 women) or goal = keep/gain muscle;
  - (c) surplus ≤ 0.20·E (default 5–10 %);
  - (d) floors from A9.
- **Pause** during A4 hold/calibrating or a diet break.
- **Symmetric ρ:** steady state does not depend on a ρ error. Simulation: true TDEE 2,500 and controller ρ 5,000 still converge to 1,950 in ~4 weeks. Plausible ρ runs ~5,000–9,400 [8][40].
- Evidence: moderate (logic), **heuristic (clamp thresholds)**.
- **No exercise kcal.** Apple Watch EE MAPE runs 9.71–151.66 % [44]; average compensation is 28 % [48]. In fallback mode use *minutes* for PAL, never kcal.

**§1.6 A7/A8: projection**
- Hall model (port of `bw`, MIT) for projections. Constants: ρF 9,440.727, ρL 1,816.444, ρG 4,206.501 kcal/kg, …
- Rule of thumb: 100 kJ/day ≈ 24 kcal → about 1 kg at steady state; half-time about 1 year; 95 % after about 3 years (an average overweight adult) [41].
- 3,500 kcal/lb only fits people with more than 30 kg of fat [40]. Thomas 2013: the 3,500 rule "đánh giá quá cao rất nhiều" [42].
- **"Không bao giờ hứa 'X kg vào ngày Y' bằng phép tính tĩnh."** Beyond 6 months is illustrative.
- A8 is display-only: `f = 10.4/(10.4 + FM)`.

**§2.1 A6: rates**

| Goal | Rule |
|---|---|
| Lose | Presets 0.25/0.5/0.75/1.0, default 0.5, cap 1.0. If lean or keeping muscle: ≤ 0.7 and deficit ≤ 500. The **1.0 preset only for BMI ≥ 27.5** (Asian) |
| Gain | 0.1/0.25/0.5, default 0.25. **Novice ≤ 0.5, advanced ≤ 0.25**. Surplus 5–10 % (cap 20 %), evidence weak |
| Recomp | Maintenance ±5 % |
| Maintain | ±0.1 |

- Auto flag: observed > 1.5 %/wk for 2 weeks, or > 1 %/wk when BMI < 20.
- Evidence:
  - Helms 2014 [51]: 0.5–1 %/wk.
  - Garthe 2011 [52]: 0.7 %/wk → LBM +2.1 %; the 1.4 % group actually reached ~1.0 % → LBM −0.2 %.
  - Murphy & Koehler 2022 [53]: a ~500 kcal deficit blocks LBM gain.
  - AHA 2013 [54]: 5–10 % loss in 6 months with a ≥ 500 kcal deficit.
  - Iraki 2019 [55]: surplus 10–20 %.
  - Helms 2023 [56]: +5 % vs +15 %; faster gain is mostly skinfold; 5–10 % is an extrapolation.

**§2.2 A9: safety gate**

| Condition | Action |
|---|---|
| Under 18 | Blocked |
| Pregnant | No deficit; IOM/ACOG gain guidance [68] |
| Breastfeeding | ≤ 0.5 kg/wk [67] |
| Insulin/sulfonylurea | Deficit only with doctor confirmation; no fasting templates [66] |
| CKD or eGFR < 60 | Protein 0.8 g/kg (avoid > 1.3; dialysis 1.0–1.2) [69] |
| ED history or SCOFF ≥ 2 | Restricted mode, no numbers |
| **BMI < 18.5 and wants to lose** | **Blocked** |
| BMI ≥ 40 | Co-management with a doctor |

- **Runtime**
  - Floors ≥ 1,200 (female) / 1,500 (male), never < 800. The AHA ranges are prescriptions for overweight adults; the app uses them as a conservative floor [54].
  - EA warning is a soft flag (< 30 kcal/kg FFM, not diagnostic) [59][60].
  - Re-screen triggers: rate > 1.5 %/wk for 2 weeks; **target at the floor > 2 weeks**; BMI < 20 while cutting.

**§3.2 A10: protein**

```
ref_kg = BW if BMI < 30 else weight at BMI 25          (heuristic, weak)
no RT 1.4 | RT maintenance/surplus 1.6 (≤ 2.2) | RT deficit 2.0 | lean RT deficit (opt-in cut) 2.4 (1.9–3.2)
age ≥ 65 → min 1.2 ; CKD → 0.8 (overrides) ; VN-2026 default cap 2.0, above only in a dated, flagged cut phase ; absolute cap 3.2
protein_g = base × ref_kg, recomputed weekly from trend weight
per meal: ≥ 3–4 meals, 0.4 g/kg (0.3–0.55, ≈ 20–40 g)
```

- Morton 2018 [76]: the benefit plateaus at 1.62 g/kg (CI 1.03–2.20).
- Jäger 2017 [78]: 1.4–2.0 g/kg.
- Longland 2016 [80]: 2.4 vs 1.2 g/kg in a −40 % deficit.
- Viện Dinh dưỡng advises ≤ 2 g/kg long-term [86], which has no DOI.
- Evidence: strong for 1.6–2.2, moderate for the deficit levels.

**§3.3 A11: fat, carbohydrate and fibre**

```
F_floor = max(0.20·target/9, 0.5·BW) ; F = max(F_floor, fat_share·target/9), fat_share default 0.25 (NIN ceiling), range 0.20–0.35
C = (target − 4P − 9F − 7·alcohol)/4 ; soft warning if C < 3·BW and training ≥ 5 h/wk ; soft note if 4C < 0.50·target
fibre_floor 21 g (men 18–49) | 18 g (women) | 20/17 g from age 50 ; fibre_good = 14·target/1000
```

- Atwater factors 4/4/9/7. Evidence: moderate.

**§4.4 Thresholds**

| Index | Cut-offs | Source |
|---|---|---|
| BMI (QĐ 2892/QĐ-BYT 2022, via Tran 2026 [124]) | < 18.5 thiếu cân; 18.5–22.9 bình thường; 23–24.9 thừa cân; ≥ 25 béo phì. The obesity grade II boundary still needs checking against the original document | [124] |
| WHO 2004 Asian action points | 23 / 27.5 / 32.5 / 37.5. These are action points, not a classification | [123] |
| WHtR (NICE, BMI < 35) | 0.40–0.49 healthy; 0.50–0.59 increased; ≥ 0.60 high | [125] |
| WHtR, Vietnamese metabolic syndrome | 0.53 (male) / 0.51 (female) | [126] |
| WHtR and fitness | Fitness declines from ~0.48–0.50 | [127] |

**§4.5 Gate (synthesis, not validated)**

```
fat_loss_first if WHtR ≥ 0.50 or BMI ≥ 25 …
recomposition  if 0.47 ≤ WHtR < 0.50 …
lean_gain_ok   if WHtR < 0.47 and BMI < 23 and %BF band not elevated
hysteresis: 2 consecutive weekly WHtR readings
metabolic-risk tier: WHtR ≥ 0.53 (male) / ≥ 0.51 (female)
```

**§4.6 Measurement cadence**
- One fixed waist site: midway between the lowest rib and the iliac crest, morning, after exhaling, measured twice and averaged. Store the site with each reading.
- Tape every **2–4 weeks**.
- Compare only within one method, and over **≥ 8–12 weeks**.
- The progress screen shows waist, weight trend, WHtR (and photos, which the owner dropped). Never "estimated %BF change".

### 1.3 Code facts (worktree HEAD)

**`profiles`** (`packages/db/src/schema/profile.ts`)
- `sex` ∈ {male, female}; `birth_year`; `height_cm`; `weight_kg` (from onboarding).
- `waist_cm` is nullable but **required by onboarding**; `neck_cm` is optional.
- `job_activity` ∈ {sedentary, light, moderate, heavy}.
- `goal` ∈ {gain, lose, recomp}; `rate_pct_per_week` is numeric(4,2), **stored positive** (recomp stores 0).
- `level` ∈ {novice, intermediate, advanced}.
- `days_per_week` ∈ {4, 5}; `minutes_per_session` ∈ {45, 60, 75, 90}.
- **There is no target-weight column.**

**Onboarding copy** (`_onboard.bat-dau.ho-so.tsx`)
- Legend "Công việc hằng ngày".
- sedentary "Ngồi nhiều", light "Đi lại nhẹ", moderate "Vận động vừa", heavy "Lao động nặng". There is no further description.

**`GoalStep.tsx`** (shared by onboarding and Cài đặt)
- lose offers 0.25 / 0.5 (khuyên dùng) / **0.7** / **1.0**; gain offers 0.25 (khuyên dùng) / 0.5.
- Defaults: lose 0.5, gain 0.25, recomp 0.
- **Nothing enforces the lean 0.7 cap or the advanced gain cap.** The engine must do it.

**`screen()`** (`packages/engine/src/screening.ts`) returns these `limits`:
- `noCalorieDeficit` = pregnant **or** breastfeeding (one merged answer);
- `deficitCapMild` = insulin/sulfonylurea && !attestedClearance;
- `noHighProtein` = kidney disease;
- `moderateOnly`, `startNovice`.
- There is no SCOFF and no hide-numbers mode yet.

**Engine helpers**
- `parseKg` (`units.ts`) accepts `^\d{1,3}([.,]\d{1,2})?$`, 0 < kg ≤ 500.
- `formatNumberVi`.
- `weekStartLocal`.
- Session timing: `SESSION_TIME = {warmupMin 5, workSec 40, transitionMin 1}`, `REST_SEC = {compound 120, isolation 90}`.

**Evidence cards** (`packages/content/src/evidence.ts`)
- Shape: `{ruleId, titleVi, bodyVi, sources[{citation, doi?, pmid?, strength: strong|moderate|weak|heuristic}]}`.
- The `RuleId` union lives in `packages/engine/src/domain.ts`.

**Schema:** no weigh-in, waist-history or energy-target table exists yet (migrations 0000–0005).

---

## 2. Daily target: RMR → PAL → TDEE0 → rate → balance → clamps → macros

### 2.1 RMR (Mifflin is used; Henry and Ganpule are display only)

- `age = VN calendar year(now) − birth_year`. This matches `birthYearFromAge`; it can be one year high before the birthday, which is an error of ≤ 5 kcal.
- Weight `W` is chosen in this order: the EMA trend if it exists, else the latest accepted weigh-in, else `profiles.weight_kg`.
- Use the **full (original) Mifflin**, per the research principle 5 "hệ số từ bài gốc":

```
mifflin = 9.99·W + 6.25·H_cm − 4.92·A + (male ? 166 : 0) − 161
henry   = MJ(sex, age band: A < 30 | 30 ≤ A < 60 | A ≥ 60; H in metres) × 239.006
ganpule = (0.0481·W + 0.0234·H_cm − 0.0138·A − (male ? 0.4235 : 0.9708)) × 1000 / 4.186
band    = [min(mifflin, henry, ganpule), max(…)]
```

The short Mifflin form differs from the full one by 1.6–4.3 kcal in the vectors below.

**Golden vectors (kcal/day, 2 decimals)**

| Case | Mifflin full | Mifflin short | Henry | Ganpule | Band |
|---|---|---|---|---|---|
| A: male 30 y, 175 cm, 80 kg | **1750.35** | 1748.75 | 1718.21 | 1697.44 | 1697.44–1750.35 |
| B: female 25 y, 158 cm, 52 kg | **1222.98** | 1221.50 | 1226.63 | 1166.41 | 1166.41–1226.63 |
| C: female 60 y, 148 cm, 48 kg | **948.32** | 944.00 | 1041.68 | 949.16 | 948.32–1041.68 |
| D: male 30 y, 170 cm, 70 kg | **1619.20** | 1617.50 | 1577.44 | 1554.59 | 1554.59–1619.20 |
| E: male 29 y, 168 cm, 62 kg (Henry 18–30 band) | **1531.70** | 1530.00 | 1528.16 | 1454.78 | 1454.78–1531.70 |

### 2.2 PAL

- `PAL = clamp(PAL_BASE[job_activity] + 0.025 × (days_per_week × minutes_per_session / 60), 1.4, PAL_MAX)`.
- The mapping and its justification are in §3.

### 2.3 TDEE0 and its display band

- `E0 = Math.round(mifflin × PAL)`. Display band = `round10(band_min × PAL)–round10(band_max × PAL)`.
  - Example A: PAL 1.6 → E0 = round(2800.56) = **2801**; band 2,720–2,800.
- "Vì sao?" must say the equations agree within ~50–100 kcal, but the **individual** error is larger: CI95 > 450 kcal [8], IAEA −970/+1,470 at 2,400 [9]. The weekly controller corrects it.

### 2.4 Effective rate r_eff (%BW/week, signed)

```
lean = BMI(W) < 23 && waist/height < 0.47          // proxy, see C5; evaluated at each weekly evaluation
lose:   BMI < 18.5 → 0                             // A9 block (C17)
        else −min(rate, lean ? 0.7 : 1.0, deficitCapMild ? 0.25 : ∞)
gain:   +min(rate, level === "advanced" ? 0.25 : 0.5)
recomp: 0
noCalorieDeficit → controller frozen (§5.11), not an r_eff case
```

### 2.5 Balance

- `b = RHO × r_eff × W / 100 / 7` (kcal/day).
- **Units trap:** ρ multiplies kg/**day**.
  - Example: 1.0 %/wk at 70 kg = 0.7 kg/wk = 0.1 kg/day → **770 kcal/day**.
  - Using kg/week by mistake gives 7,700 × 0.7 = 5,390 kcal/day (7× off).
  - For user A, 0.5 %/wk at 80 kg = 0.4 kg/wk → b = −440.

### 2.6 Clamp chain (shared by the first target, goal changes and weekly updates)

```
maxDeficit(E) = noDeficit ? 0                                   // BMI < 18.5 with goal lose
              : min(0.25·E, 750, (lean || goal ≠ "lose") ? 500 : ∞, deficitCapMild ? 2.75·W : ∞)
              // 2.75·W = RHO × 0.25 % × W / 7, the gentlest preset
clampChain(T*, {Tprev, exemptStep, E}):
  T = T*
  (a) if (!exemptStep && Tprev != null) T = clamp(T, Tprev − 150, Tprev + 150)
  (b) T = max(T, E − maxDeficit(E))
  (c) T = min(T, 1.20·E)
  (d) T = max(T, FLOOR[sex])          // last: floors always win, even over (a) and (c)
  return { T, lo: max(E − maxDeficit(E), FLOOR), hi: 1.20·E }
```

- Safety bounds come after (a). A floor or a screening limit may therefore force a jump **larger than 150**, which is intended.
- (d) after (c): if `1.2·E < floor` (E < 1,250 male / 1,000 female), the floor wins.
- `trace` records which of a/b/c/d bound. It feeds "Vì sao?" (`rule_id`s).

### 2.7 Macros (computed with the week's T and the trend W stored at evaluation, so the week stays stable)

```
refKg  = BMI < 30 ? W : 25 × (H_m)²
g/kg   = noHighProtein ? 0.8 : (goal === "lose" && r_eff < 0) ? (lean ? 2.4 : 2.0) : 1.6
P      = round(g/kg × refKg)
F      = round(max(0.27 × T / 9, 0.5 × W))        // the 20 % floor is implied by 27 %
C      = max(0, round((T − 4P − 9F) / 4))
fibre  = good round(14 × T / 1000); minimum 21 (male < 50) | 18 (female < 50) | 20 (male ≥ 50) | 17 (female ≥ 50)
notes  = (h ≥ 5 && C < 3·W) → "tinh bột thấp so với mức tập"; (4C < 0.5·T) → "dưới dải 50–65 % của Viện Dinh dưỡng" (soft)
per meal ≈ round(0.4 × refKg) g, ≥ 3–4 meals
```

- The 2.4 level carries the label "vượt khuyến nghị dài hạn ≤ 2 g/kg của Viện Dinh dưỡng" (C4).
- Kidney copy: "app không nâng đạm; mức phù hợp do bác sĩ quyết định" (C12).

### 2.8 Worked start targets (first activation; no ±150; T rounded to 10)

| ID | Inputs | E0 | r_eff, b | Clamp trace | **T** | r_plan (%/wk) | Macros (P / F / C / fibre good, min) |
|---|---|---|---|---|---|---|---|
| T1 | A, waist 88 (BMI 26.12, WHtR 0.503, not lean); sedentary 4×60 (PAL 1.6); lose 0.5 | 2801 | −0.5, −440 | none (2361) | **2360** | −0.50 | 160 / 71 / 270 / 33, 21; 4C/T = 45.8 % → NIN note |
| T2 | C, waist 75 (BMI 21.91, WHtR 0.507); sedentary 4×45 (PAL 1.575); lose 1.0 | 1494 | −1.0, −528 | b → 1120.5, then **d floor** | **1200** | −0.557 | 96 / 36 / 123 / 17, 17 |
| T2b | Same as T2, waist 68 (WHtR 0.459, lean) | 1494 | −0.7, −369.6 | **d floor** | **1200** | −0.557 | 115 (2.4) / 36 / 104 / 17, 17 |
| T3 | D, waist 85 (BMI 24.22, WHtR 0.5); light 5×60 (PAL 1.775); lose 1.0 | 2874 | −1.0, −770 | **b** (cap 718.5) → 2155.5 | **2160** | −0.927 | 140 / 65 / 254 / 30, 21 |
| T3b | Same as T3, insulin without clearance (`deficitCapMild`) | 2874 | −0.25, −192.5 | none | **2680** | −0.252 | 140 / 80 / 350 / 38, 21 |
| T4 | B, waist 66 (BMI 20.83, WHtR 0.418, lean); sedentary 4×60 (PAL 1.6); lose 1.0 → capped 0.7 | 1957 | −0.7, −400.4 | none (cap 489.25) | **1560** | −0.694 | 125 (2.4) / 47 / 159 / 22, 18 |
| T5 | Male 22 y, 172 cm, 60 kg, waist 72; sedentary 5×60 (PAL 1.625); gain 0.5, novice | 2553 | +0.5, **+330 = 12.9 % of E0** | none | **2880** | +0.495 | 96 / 86 / 431 / 40, 21 |
| T5b | Same as T5, level advanced → rate 0.25 | 2553 | +0.25, +165 (6.5 %) | none | **2720** | +0.253 | 96 / 82 / 400 / 38, 21 |
| T6 | A, recomp | 2801 | 0, 0 | none | **2800** | 0 | 128 / 84 / 383 / 39, 21 |
| T7 | A body, heavy job 5×90, gain 0.25 | PAL 2.2875 → **4004**; spec cap 2.1 → 3676 | +0.25, +220 | none | **4220** (spec cap: **3900**) | +0.245 | n/a (shows the C2 impact: 320 kcal) |
| T8 | T1 with `noHighProtein` | 2801 | as T1 | none | 2360 | −0.50 | **64** (0.8) / 71 / 366 |

All macro grams were computed with §2.7 (`Math.round`; `Math.round(430.5) = 431` and `Math.round(399.5) = 400`). The 4C/T shares are T1 45.8 %, T2 41.0 %, T3 47.0 %, T4 40.8 % and T8 62.0 %. Most deficit rows therefore get the soft "dưới dải 50–65 %" note.

---

## 3. Task 1: mapping `job_activity` onto the A2 PAL table, and how training hours enter

| `job_activity` | Onboarding label | A2 row (occupational part) | `PAL_BASE` |
|---|---|---|---|
| sedentary | Ngồi nhiều | "Văn phòng, ít đi lại" (raw: desk job, little movement) | **1.5** |
| light | Đi lại nhẹ | "Ngồi làm việc nhưng có đi lại…" | **1.65** |
| moderate | Vận động vừa | "Đứng/đi lại khi làm…" | **1.85** |
| heavy | Lao động nặng | "Lao động rất nặng…" | **2.1** |

- `h = days_per_week × minutes_per_session / 60` ∈ {3, 3.75, 4, 5, 6, 6.25, 7.5}.
- All of it counts as **moderate**: `h_moderate = h`, `h_strenuous = 0`.
- `PAL = clamp(PAL_BASE + 0.025·h, 1.4, PAL_MAX)`.

**Justification**

1. **Map on the job, not on leisure.**
   - Onboarding asks only "Công việc hằng ngày". The gym schedule is asked separately.
   - A2 rows 3–5 bundle leisure or sport ("có chút vận động giải trí", "vận động giải trí hằng ngày", "tập thể thao hằng ngày"). Matching on their occupational half, and replacing their leisure half with the explicit gym hours, avoids double counting.
   - The raw notes define the increments as "weekly hours of moderate *leisure* activity", which confirms the split.
2. **Row 1 (1.4) is not offered.**
   - It is "Rất ít vận động", about the 15th percentile of NNR 2023 [13]. Every Forge user trains 3–7.5 h/week.
   - 1.4 stays as the clamp floor.
   - Sanity check: sedentary at 4×60 gives **1.60**, which is NNR's "typical" PAL and Black 1996's 1.60 (1.55–1.65).
3. **Gym hours are moderate.**
   - NNR's increments imply ΔPAL = (MET − 1) h / 168 h per weekly hour. So 0.025 ↔ **≈ 5.2 MET** and 0.05 ↔ **≈ 9.4 MET**.
   - A Forge session is mostly rest: about 40 s of work per set (`SESSION_TIME.workSec`) against 90–120 s rest (`REST_SEC`), plus a 5 min warm-up. That is ~25–30 % work.
   - The session-average intensity therefore sits in the moderate band, even when the work bouts are vigorous.
   - The 2024 Adult Compendium (research 03 ref 67, DOI `10.1016/j.jshs.2023.10.010`) puts resistance-training codes in the moderate range, up to ~6 MET for vigorous bodybuilding/power lifting. **The exact code values are not in the repo docs**; verify them on pacompendium.com before quoting in a card.
   - Counting gym time as strenuous would add up to +0.1875 PAL (≈ +330 kcal at RMR 1,750). That is a systematic over-estimate, and for lose users it would hide progress for weeks.
4. **Plyometrics** (≤ 2 short blocks/week) are not separated out.
5. **`sport_sessions` (football, badminton) do not enter PAL** in Part 2.
   - They are irregular, and the weekly controller absorbs their average effect.
   - Adding them would make the prior jump week to week.
   - Upgrade path: `h_strenuous` = mean weekly minutes of sport with sRPE ≥ 7 over the last 28 days, ÷ 60.
6. **Clamp: C2.** Only heavy rows exceed 2.1. Moderate tops out at 2.0375.

**All 32 combinations (PAL with cap 2.4 / with cap 2.1)**

| Job | 4×45 | 4×60 | 4×75 | 4×90 | 5×45 | 5×60 | 5×75 | 5×90 |
|---|---|---|---|---|---|---|---|---|
| sedentary | 1.575 | 1.6 | 1.625 | 1.65 | 1.59375 | 1.625 | 1.65625 | 1.6875 |
| light | 1.725 | 1.75 | 1.775 | 1.8 | 1.74375 | 1.775 | 1.80625 | 1.8375 |
| moderate | 1.925 | 1.95 | 1.975 | 2.0 | 1.94375 | 1.975 | 2.00625 | 2.0375 |
| heavy | 2.175 / 2.1 | 2.2 / 2.1 | 2.225 / 2.1 | 2.25 / 2.1 | 2.19375 / 2.1 | 2.225 / 2.1 | 2.25625 / 2.1 | 2.2875 / 2.1 |

At RMR 1,750 the cap choice moves heavy users' E0 by 131–328 kcal/day; example T7 shows 320.

---

## 4. Task 2: conflicts and resolutions

"Brief" means it was decided explicitly in the owner-approved brief. Otherwise the spec binds, and research fills the gaps.

| # | Topic | Spec | Research | Resolution (who wins) |
|---|---|---|---|---|
| C1 | RMR for trained users | Mifflin default; Katch/Cunningham only with reliable FFM | `selectRmr`: ten Haaf when RT ≥ 3/wk and ≥ 6 months, or sport ≥ 5 h/wk. That would cover most Forge users | **Mifflin for everyone** (spec = brief). There is no FFM in Part 2. ten Haaf reads +16–18 % in small untrained Vietnamese (inferred); Mifflin's under-prediction in athletes [19] is corrected by the controller. Show the Mifflin/Henry/Ganpule band |
| C2 | PAL ceiling | "PAL từ 1.4 đến 2.1" | clamp 1.4–2.4 | **2.4 (brief explicit)**; amend spec §8.1. Owner decision: only heavy rows differ (2.175–2.2875), by 131–328 kcal (T7). Spec-strict alternative: one constant, 2.1 |
| C3 | Weekly step | ±150 | (a) ±200 | **±150** (spec = brief). Exempt: the first activation and any goal or rate change (research (a)). The safety clamps (b)–(d) may exceed it; undo is not limited |
| C4 | Protein, lean in deficit | 2.4 g/kg, automatic | default cap 2.0 (VN-2026); 2.4 only in a dated, opt-in "cut phase" | **2.4 automatic while goal = lose and lean** (spec = brief). It ends when the goal changes. Card label: "vượt khuyến nghị dài hạn ≤ 2 g/kg của Viện Dinh dưỡng". Maintenance "1.6 (tối đa 2.2)" vs the VN cap 2.0 is moot, because the engine uses 1.6 |
| C5 | "Lean" without BF % | lean (no definition) | BF % < 15 (male) / < 25 (female) | **lean := BMI < 23 && WHtR < 0.47** (research §4.5 `lean_gain_ok` minus the %BF term), using trend weight and latest waist, evaluated weekly. Heuristic. Waist is always known because onboarding requires it |
| C6 | Loss 1.0 %/wk | cap 1.0 for all; lean ≤ 0.7 | 1.0 preset only for BMI ≥ 27.5 | **Spec**: 1.0 allowed when not lean. The engine enforces the lean 0.7 cap, because GoalStep offers 1.0 to everyone. The deficit cap still limits the result (T3: −0.93 %/wk effective) |
| C7 | Gain rate by level | 0.25 default only | novice ≤ 0.5, advanced ≤ 0.25 | Research fills the gap: **advanced is capped at 0.25** (T5b) |
| C8 | Surplus | "ăn dư 5–10 %" (with 0.25 %/wk) | ρ·rate, cap 20 %, default 5–10 % | **ρ·rate with a 20 % cap (brief)**. 5–10 % describes the 0.25 %/wk default (T5b: 6.5 %). Owner decision: 0.5 %/wk novice gives **12.9 %** (T5). If 5–10 % must be a hard cap, set `SURPLUS_CAP = 0.10` |
| C9 | Fat default | 27 % | 25 % (Viện Dinh dưỡng ceiling 20–25 %) | **27 %** (spec = brief). The card states the NIN 25 % ceiling honestly. Owner-visible |
| C10 | Breastfeeding | no deficit | ≤ 0.5 kg/wk allowed | **No deficit** (spec). `screen()` already merges pregnancy and breastfeeding into `noCalorieDeficit`, and the controller is **frozen** (§5.11) |
| C11 | Insulin/sulfonylurea | no deficit beyond "mild" without clearance | deficit only with clearance | **Spec**, with mild := **0.25 %BW/wk**, the gentlest preset (⇔ deficit ≤ 2.75·W kcal). Heuristic. `deficitCapMild` already includes `!attestedClearance` |
| C12 | Kidney | "không áp dụng mức đạm cao" | 0.8 g/kg (KDIGO G3–G5) | **0.8 g/kg** (the adult RDA level; KDIGO [69]), with copy deferring to the doctor. Flagged: closest to §8.7 "không khuyên y tế" |
| C13 | Adaptive TDEE A4 | §8.1 needs ≥ 4 food-log days/week; §7.7 "calo trung bình và mức tuân thủ"; §14 Part 4 | needs intake logs; fallback "phương trình + huấn luyện chỉ theo xu hướng cân" | **Fallback controller** (§5), because the owner said "Không ghi món". Spec amendments in §10 |
| C14 | A5 pre-compensation | n/a | at a goal change `/(1 − β)`, β = 0.24, needs I0 = logged intake | **Dropped.** There is no I0. With the proxy I0 := current T it would inflate goal-change jumps by 1.32× (440 → 579 kcal). The closed loop absorbs adaptation at ≤ 150/wk |
| C15 | Low energy-availability warning | §8.1 "Có cảnh báo khi năng lượng sẵn có thấp" | EA needs intake + FFM; soft flag only | **Replaced** by the research behaviour triggers (§5.11: fast loss, at the floor for > 2 weeks, BMI < 20 while cutting) |
| C16 | Plateau detection | §8.5 needs ≥ 80 % logging; pause after Tết, weddings, drinking | A4/A5 | **No separate plateau alert.** The controller is the plateau response. For special weeks the user taps "Hoàn tác" |
| C17 | BMI < 18.5 and lose | silent | A9: block | **Adopt**: r_eff = 0 and maxDeficit = 0, so the controller targets weight-stable. Copy suggests changing the goal |
| C18 | Check-in timing | Sunday evening [Claude] | weekly | **Brief**: lazy at the first request on or after Monday 00:00 +07, using data through Sunday. A Sunday reminder is Part 4 (push) |
| C19 | Charts | §11 Recharts | — | **Brief**: inline SVG, no chart library |
| C20 | %BF range | §8.1 Navy + RFM | §4.1 default Ho-Pham + RFM + Lee 2021; Navy optional; Army out | **Out of Part 2** (brief non-goal). Recorded for later; the spec wins then unless amended |
| C21 | Weigh-ins per day | one, optional | average multiple readings | **Brief**: one row per (user, local date). Re-entry replaces it, as a correction |
| C22 | Waist cadence | §7.7 shows waist weekly | tape every 2–4 weeks; compare over ≥ 8–12 weeks | The check-in shows the latest waist and **asks for a new one only when the last is ≥ 14 days old** |
| C23 | EMA α | ≈ 0.1 | 0.10, with presets 0.05/0.20 | **Fixed 0.10** (no presets) |
| C24 | Which rate the user sees | — | A3 rate (EMA, 14 days) vs A4 raw regression | The headline and Tiến độ use A3. The check-in "Vì sao?" shows the controller's Huber rate, because spec §7.8 says to show the numbers the rule used |
| C25 | Fibre | 14 g/1,000 kcal | adds the NIN floor 21/18 (20/17 from 50 y) | **Show both**: "tối thiểu" (NIN) and "tốt" (14/1,000) |
| C26 | refKg at BMI ≥ 30 | silent | weight at BMI 25 (heuristic) | **Adopt** |
| C27 | Mild-deficit number, lean number, kidney number | undefined | partly undefined | Fixed above (C5, C11, C12), each labelled heuristic in "Vì sao?" |

---

## 5. Task 3: the weight-trend-only weekly controller

### 5.1 Model (stated outright)

- There are no intake logs. **The only intake proxy is the target that was in force each day.**
- **E** is therefore "maintenance *at your adherence*". This is the same framing research uses for A4 ("mức duy trì hiệu dụng theo cách ghi nhật ký của bạn").
- Energy balance over a regression window:

```
mean intake ≈ T̄_w (day-weighted mean of applied targets)  ⇒  Ê = T̄_w − RHO · ŝ        (ŝ in kg/day)
```

- **Belief update (damped):** `E_new = E_prev + G·(Ê − E_prev)`, then `T* = E_new + b`, then the clamp chain from §2.6.
- **Identity with the brief's "damped ρ × (goal − observed)":**
  - Assume the target was constant over the window (`T̄_w = T_prev`) and was unclamped (`T_prev = E_prev + b`).
  - Then `T* − T_prev = G·(T_prev − ρŝ − E_prev) = G·(b − ρŝ) = G·ρ·(s_goal − ŝ)`, where `s_goal = r_eff·W/100/7`. This holds up to E/T rounding and the trend-weight change in b.
  - The T̄_w term is the only addition. It stops the controller re-counting a cut it already made. §5.14 shows the naive form overshoots by 90–135 kcal.
- If the user is consistently above target, E drifts low and T follows it down. The floors and caps are the stop, plus the "at floor" warning (§5.11).

### 5.2 State and data

- **Weigh-ins:** `(user, local_date)` unique, `kg`, `status ∈ {ok, confirmed, excluded}`. Accepted = ok + confirmed.
- **Target rows:** `effective_from` (local date), `week_start`, `kind ∈ {start, weekly, goal_change}`, `target_kcal` (T), `maintenance_kcal` (E), `balance_kcal` (b), `status`, `large_change_day`, the inputs JSON (window, n, ŝ, T̄_w, Ê, E_prev, trace) for "Vì sao?", the previous T and E for undo, `undone_at`, and a goal snapshot.
- `targetAt(d)` = T of the latest **non-undone** row with `effective_from ≤ d`.

### 5.3 Window for the evaluation Monday `m`

```
end   = m − 1                                     // the Sunday before; weekStartLocal() gives m
start = max(m − 28, largeChangeDay + 7)           // TRANSITION
for consecutive accepted weigh-ins (p, q) inside [start, end]: if q − p > 7 → start = q   // GAP_RESTART
pts   = accepted weigh-ins in [start, end]; x = t = days since start; one value per day
```

### 5.4 Hold rules (checked in this order; T and E unchanged, but (b)–(d) are re-applied with the current context)

1. **`calibrating`**, if `start > m − 14`.
   - This fires after the first activation, any goal/rate change, a |ΔT| > 300 change, or a > 7-day gap.
   - The first eligible Monday is the earliest Monday ≥ `largeChangeDay + 21`.
2. **`few_weighins`**, if fewer than 4 accepted weigh-ins fall in `[m − 7, m − 1]`.
3. **`too_little_data`**, if `pts.length < 8` or `last − first + 1 < 14` (calendar span, inclusive).
   - Tests pin 13 vs 14 with W7.

### 5.5 Robust slope `ŝ`: Huber IRLS on raw weights

```
start: OLS (all weights 1)
repeat ≤ 50 times:
  r_i = y_i − (a + b·t_i)
  s   = max(0.3, 1.4826 × median(|r_i|))          // σ floor 0.3 kg as in A4
  c   = 1.345 × s
  w_i = |r_i| ≤ c ? 1 : c/|r_i|
  weighted LS → (a, b); stop when |Δb| < 1e-9 kg/day
ŝ = b (kg/day)
```

**Golden vectors (tolerance 1e-6)**

| # | Data | OLS | Huber |
|---|---|---|---|
| V1 | `y = 80 − 0.05t`, t = 0..20 | −0.05 | **−0.05** |
| V2 | V1 with +2.0 at t = 20 | −0.024026 | **−0.043629** (6 iterations; w(t = 20) = 0.2109) |
| V3 | V1 with +2.0 at t = 10 | −0.05 | **−0.05** (a centre outlier has no leverage) |
| V4 | 14 days, true −0.4 kg/wk; y = 80.3, 79.7, 80.0, 80.3, 79.4, 79.7, 79.9, 79.3, 80.1, 79.4, 79.5, 78.9, 79.5, 79.3 (t = 0..13) | −0.066154 | **−0.066170** (−0.463 kg/wk) |
| V5 | V4 without t = 2, 5, 9, 11 and with +1.8 at t = 12: (0, 80.3) (1, 79.7) (3, 80.3) (4, 79.4) (6, 79.9) (7, 79.3) (8, 80.1) (10, 79.5) (12, 81.3) (13, 79.3) | +0.004260 | **−0.025999** (−0.182 kg/wk; 17 iterations; w(t = 12) = 0.409) |

V5 is honest about what 10 sparse points can do. The excluded-outlier rule (> 2.5 kg) does not catch a +1.8 kg salty-dinner spike; Huber halves its pull.

### 5.6 Estimator and the gain G = 0.4 (derivation)

```
T̄_w  = mean over days d ∈ [first, last − 1] of targetAt(d)    // intake on day d moves weight d → d+1
Ê    = T̄_w − RHO × ŝ
E_new = Math.round(E_prev + G × (Ê − E_prev))
```

- **Uniform-mean approximation.** OLS actually weights local slopes with a parabola peaking mid-window. A single step change of ΔT is therefore misattributed by at most 0.096·ΔT (≤ 15 kcal for ΔT = 150). That is far below the measurement SD.
  - Upgrade path: weight `T(d)` by the OLS kernel `c_d = Σ_{t_i > d} w_i (t_i − t̄)/Σ w_i (t_i − t̄)²`. This makes Ê exact on noise-free data.
- **Gain** is modelled as E being a random walk, and each evaluation as one noisy measurement Ê.
  - Process variance per week: A4's Q = 40 kcal/day per day gives q = 7·40² = 11,200 (SD 106).
  - Measurement SD: Hall & Chow [8] report **180 kcal/day** for 28 daily weigh-ins at 0.5 kg noise. This is the conservative, cited value.
  - Steady-state Kalman gain: `K = x/(x + R)`, with `x = (q + √(q² + 4qR))/2`.

| R used | K_ss | Posterior SD |
|---|---|---|
| 180² (Hall & Chow) | **0.44** | 119 |
| 2·180² (approximation: consecutive 28-day windows share 21 days, so assume half the information. A4's `OVERLAP_K` belongs to a daily-update formula and is only the inspiration) | **0.34** | 148 |
| 255² / 139² / 90² (derived 14/21/28 days, independent noise; optimistic lower bounds) | 0.34 / 0.525 / 0.67 | — |

- The first update (prior SD 230–500 [8], R = 180²–255²) would want K₁ = 0.50–0.89. However, with G = 0.4 the ±150 cap already binds for any measured gap ≥ 375 kcal, so a higher first gain buys little.
- **Choice: G = 0.4.** It sits between the overlap-corrected 0.34 and Hall & Chow's 0.44. Real noise is autocorrelated (water) and adherence varies, and both push toward the low end. Label it **heuristic**.
- Monte Carlo check (this sheet's simulation, heuristic): σ 0.5 kg independent noise, weighing on 5/7 days, perfect adherence, 200 runs × 16 weeks, prior E0 2801, b −440.

| G | Target changes / 16 wk | Mean abs error, weeks 5–8 (kcal) | Mean abs error, weeks 9–16 | Max deviation, weeks 9–16 |
|---|---|---|---|---|
| 0.3 | 3.5–6.0 | 44–172 | 34–50 | 160–210 |
| **0.4** | 4.8–6.6 | 55–130 | **45–47** | 200 |
| 0.5 | 5.9–7.3 | 63–116 | 53 | 230 |
| 0.7 | 7.4–8.3 | 74–111 | 65–66 | 270 |

(The ranges cover true E = 2,300 / 2,500 / 2,800 against prior 2,801.)

### 5.7 Target update and clamp order

```
r_eff, b from §2.4–2.5 with W = trend weight at the last weigh-in, lean re-evaluated
T* = E_new + b
{T: Tc, lo, hi} = clampChain(T*, {Tprev: T_prev, exemptStep: false, E: E_new})   // (a) ±150 → (b) deficit → (c) surplus → (d) floor
```

### 5.8 Dead band and rounding

- If `|Tc − T_prev| < 50` and `lo ≤ T_prev ≤ hi`: keep `T_prev`, status `on_track`. E still updates.
- Otherwise `T = round10(Tc)`, status `adjusted`.
- 50 kcal ≈ 0.045 kg/week. That is below what weekly weights can resolve, and it avoids "đổi 20 kcal" churn.
- Because E keeps converging, the residual error ends below 50 rather than below 50/G.

### 5.9 First activation, transitions, goal or rate change

- **First activation**, at the first request after Part 2 ships:
  - `E = E0`;
  - `T = round10(clampChain(E0 + b, {exemptStep: true}).T)`;
  - `effective_from = today`;
  - `largeChangeDay = today`. Moving from habitual intake to the target is usually the biggest intake change the user makes.
- **Goal or rate change** in Cài đặt (a rate-only edit counts too):
  - keep **E** (the learned maintenance does not depend on the goal);
  - recompute b;
  - `T = round10(clampChain(E + b_new, {Tprev, exemptStep: true}).T)`, effective today;
  - `largeChangeDay = today`, which restarts the window at today + 7;
  - (b)–(d) still apply.
- **Any other change with |ΔT| > 300** (only safety-forced ones are possible) also sets `largeChangeDay`.
- **Why the transition excludes the 7 days instead of damping them.** The brief says "damp", but excluding is the stronger form.
  - A glycogen/water shift is a **level step** of 1–2 kg [32], not noise.
  - A4's R × 4 down-weighting still leaves that step's bias in the slope whenever pre-change weigh-ins stay in the window.
  - Restarting the window at change + 7 removes the bias completely. The cost is ~3 weeks of `calibrating` after a large change.
- **Profile edits other than goal or rate** (job, days, minutes, height, sex, birth year, screening):
  - **Before the first evaluation that computed Ê in the epoch** (status still `calibrating`): recompute E0 and run the goal-change path. The new T takes effect today, exempt from ±150, with (b)–(d) applied.
  - **After that:** ignore the edit for E, because the controller owns E. Only re-apply (b)–(d), so screening and floor changes still win.

### 5.10 Lazy evaluation, idempotency and undo

- On any request that needs today's target:
  - if no row exists for `weekStartLocal(now)`, run **one** evaluation for that Monday (prev = latest non-undone row);
  - insert with a unique `(user_id, week_start, kind = weekly)` and `on conflict do nothing`, then re-read.
- **Skipped weeks get no rows and no catch-up.** Never stack n × ±150.
- **Undo** is allowed only during week m, only on a `weekly` row with status `adjusted`, and **only while that row is the latest non-undone row**. A goal change later in the same week therefore disables it:
  - mark it `undone`;
  - restore the previous T and E;
  - re-apply (b)–(d) with the current context, so safety still wins.
  - Undo only delays: W10 shows the same change is proposed again the next week if the data agree.

### 5.11 Screening freezes and warnings (display only, positive copy, never red)

- **`noCalorieDeficit`** (pregnancy or breastfeeding): **freeze**.
  - `E = E0` (recomputed); `T = max(FLOOR, round10(E0))`;
  - no weekly adjustments; status `paused_screening`; projection hidden.
  - Clamping at E alone is not safe: pregnancy weight gain pulls Ê down, so the loop would cut calories through the back door.
  - Copy defers to the doctor.
- **BMI < 18.5 and goal lose:** r_eff = 0 and maxDeficit = 0 (C17).
- **Warnings**, computed at evaluation (research A6 auto-flag and A9 re-screen triggers, replacing spec §8.1's EA warning):
  - `fast_loss`: controller rate `100·7·ŝ/W < −1.5 %/wk` at two consecutive evaluations, or `< −1.0` when BMI < 20;
  - `at_floor`: T = FLOOR at 3 consecutive evaluations (> 2 weeks);
  - `lean_cut`: goal lose with BMI < 20.

### 5.12 Why ±150 (for "Vì sao?")

- It is the spec/brief value. Research's ±200 is itself labelled "heuristic cho các ngưỡng kẹp".
- One weekly reading has SD ≥ 180 kcal/day (CI95 ±350) [8]. A cap of 150 keeps any single step under 1 SD of the measurement, so noise can never move the target more than 150 in a week.
- With G = 0.4 the cap binds only when the measured gap is ≥ 375 kcal (≈ 2 SD), that is, when the evidence is strong.
- 150 kcal/day ≈ 0.14 kg/week.
- A 600 kcal prior error is within ~65 kcal of the ideal after 4 weekly adjustments (11-23 to 12-14), and within ~15 after the 01-11 step (W5).

### 5.13 Worked examples (dated; computed)

**Common setup**
- User A (T1): male, born 1996, 175 cm, waist 88, sedentary 4×60, lose 0.5, intermediate, no limits.
- First activation on Mon **2026-11-02**: E0 2801, T0 **2360**, `largeChangeDay` 11-02.
- Simulated truth: the user eats exactly the target.
  - Daily morning weights: `W(11-02) = 80.000`, `W(d+1) = W(d) + (targetAt(d) − E_true)/7700`, stored to 3 decimals, all `ok`.
  - `trendKg` passed to b is the EMA trend at the last weigh-in, at 2 decimals. Tests may pass it directly.
  - The simulated W accumulates **unrounded**; only the stored weigh-in is rounded to 3 decimals.
- **What to pin**
  - Pin E (integer) and T (multiple of 10) exactly, and the status and trace too.
  - Use about ±0.1 tolerance on Ê, T̄_w and ŝ·7, and never pin Huber iteration counts or weights.
  - W2's Ê = 2500 and W9's Ê = 2500 are exact on unrounded data, because the target was constant over the window. W3, W4, W6 and W8 values come from the 3-decimal simulation.

| ID | Monday | Branch | Inputs and intermediate values | Output |
|---|---|---|---|---|
| W1 | 11-09, 11-16 | calibrating | start = max(10-12 / 10-19, 11-09) = 11-09 > m − 14 | hold, T 2360, E 2801 |
| W2 | 11-23 | normal correction (E_true 2500) | window 11-09..11-22, n 14, span 14, n7 7; ŝ −0.0181818 (−0.127 kg/wk); T̄ 2360; **Ê 2500.0**; E = round(2801 + 0.4·(2500 − 2801)) = **2681**; trend 79.78 → b −438.79; T* 2242.21; (a) [2210, 2510] ok | **T 2240** (−120). Identity: 0.4 × 7700 × (−0.0571429 + 0.0181818) = −120 |
| W3 | 11-30 | window spans the cut | window 11-09..11-29, n 21; T̄ over 11-09..11-28 = (14·2360 + 6·2240)/20 = **2324**; ŝ −0.021724 (−0.152); Ê 2491.3 (true 2500; −8.7 is the uniform-mean error); E **2605**; trend 79.63 → b −437.97; T* 2167.03 | **T 2170** |
| W4 | 12-07 | on track, dead band | n 28; T̄ 2286.67; Ê 2492.97; E **2560**; trend 79.43 → b −436.86; T* 2123.14; \|2123.14 − 2170\| = 46.86 < 50 | hold `on_track`, T 2170, E 2560 |
| W4b | 12-14 → 01-04 | convergence | 12-14: T* 2104.57 → **2100**; then T* 2090.2 / 2082.0 / 2080.9, all within 50 | 2100 held (ideal ≈ 2,070); E 2540 → 2511 |
| W5 | 11-23 → 12-14 | **±150 binds** (E_true 2200) | 11-23: ŝ +0.0208 (+0.146 kg/wk); Ê 2199.8; E 2561; trend 80.25 → b −441.38; T* 2119.63 → (a) floor 2210. 11-30: Ê 2189.0, E 2412, T* 1970.1 → (a). 12-07: E 2322 → (a). 12-14: E 2273, T* 1831.5 | **2210 → 2060 → 1910 → 1830**; holds until 01-11, then 1780 (ideal ≈ 1,765) |
| W6 | 11-30 → 12-07 | `few_weighins` | As W2, but no weigh-ins on 11-24, 11-26, 11-27, 11-29. 11-30: n7 = 3. 12-07: window 11-09..12-06, n 24, span 28, n7 7; ŝ −0.0257 (−0.180); T̄ 2302.22; Ê 2500.65; E 2609; trend 79.44 → b −436.92; T* 2172.08 | 11-30 hold (T 2240); 12-07 **T 2170** |
| W7 | 11-23 | `too_little_data` (span) | No weigh-in on 11-09 → points 11-10..11-22, n 13, span **13** | hold (T 2360) |
| W8 | 11-30 → 12-21 | gap restart | No weigh-ins 11-24..12-02. 11-30: n7 1 → hold. 12-07: gap 11-23 → 12-03 = 10 days → start 12-03 > 11-23 → `calibrating`. 12-14: calibrating. 12-21: window 12-03..12-20, n 18; ŝ −0.0337 (−0.236); T̄ 2240; Ê 2500.12; E 2609; trend 79.00 → b −434.5; T* 2174.5 | 12-21 **T 2170** |
| W9 | Wed 12-02 → 01-04 | **goal change** to recomp (rate 0) | From the W3 state (E 2605, T 2170): b = 0 → T = round10(2605) = **2610** (+440, exempt from ±150), `largeChangeDay` 12-02. 12-07 / 12-14 / 12-21: calibrating (start 12-09). 12-28: window 12-09..12-27, n 19; ŝ +0.014286 (+0.1 kg/wk); T̄ 2610; Ê 2500; E 2563; T* 2563 (Δ 47 < 50). 01-04: E 2538 | 12-28 hold `on_track`; 01-04 **T 2540** |
| W10 | 11-23 → 11-30 | undo | W2's change undone on Tue 11-24 → T 2360, E 2801 restored. 11-30: window 11-09..11-29, all at 2360; ŝ −0.018182; Ê 2500.07; E 2681; trend 79.66 → b −438.13; T* 2242.87 | **T 2240** again |
| W11 | Wed 2027-01-20 | lazy skip | No request between 12-28 and 01-17 | One evaluation for m = 2027-01-18 only (window 12-21..01-17). Weeks 12-28, 01-04 and 01-11 get no rows |
| W12 | any | frozen | `noCalorieDeficit` = true, E0 2801 | T = max(1500, 2800) = 2800, no adjustments, no projection |

### 5.14 Why the T̄_w correction (naive form overshoots)

Naive form: `T ← T + clamp(G·ρ·(s_goal − ŝ), ±150)`, with no T̄_w term. Same simulation as above. Each path lists T0, then the targets from 11-09 onward.

| E_true | Naive, G 0.4 | Belief form, G 0.4 (this sheet) |
|---|---|---|
| 2500 (ideal ≈ 2,070) | 2360, 2360, 2360, 2240, 2130, 2040, 1990, **1980**, 2000, 2030, 2060, 2080… | 2360, 2360, 2360, 2240, 2170, 2170, 2100, 2100… (monotone) |
| 2200 (ideal ≈ 1,765) | …, 1910, 1760, 1670, **1630**, 1640, 1680, 1730… | …, 2210, 2060, 1910, 1830, 1830, 1830, 1830, 1780… |

The naive form undershoots by 90–135 kcal and then oscillates. With G 0.5 it still dips to 1,930.

---

## 6. Task 4: EMA trend and outlier rule

**Accepted set and validation**
- Accepted = `ok` + `confirmed` weigh-ins, one per local date.
- API validation: 30 ≤ kg ≤ 250 (research A3) on top of `parseKg`.

**Trend**
- The trend exists from the 3rd accepted weigh-in `d3`: `trend(d3) = mean(w1, w2, w3)`.
- Before that, show the raw values and the copy "cần 3 lần cân để có xu hướng".
- For each next accepted weigh-in `(q, wq)` after `(p, wp)`:
  - for `j = 1..(q − p)`: `x = wp + (wq − wp)·j/(q − p)`, then `trend += 0.1·(x − trend)`;
  - this is linear interpolation over the missing days.
- "Giữ phẳng sau lần cân cuối" is implemented as: **the series ends at the last accepted day**, and the current trend is the value on that day.

**Outlier check at entry, for a value W on day d**
- `ref` is chosen in this order:
  - the trend at the last accepted day before d, if the trend exists;
  - else the mean of the accepted weigh-ins before d;
  - else `profiles.weight_kg`.
- **Flag** if `|W − ref| > max(2.5, 0.03·ref)`. The 3 % term only bites above a 83.3 kg reference.
- Flagged values are **excluded unless the user confirms**; a confirmed value becomes `confirmed` and is accepted.
- Flags are stored and never re-evaluated. Editing a past day recomputes the whole series, because it is a pure function.

**Displayed rate (A3)**
- `rate_kg_wk = (trend(D) − trend(D − 14)) / 2`, where D is the last accepted day.
- It is null while `D − 14 < d3`.
- `%BW/wk = 100 × rate / trend(D)`.

**Worked examples**

| ID | Data | Result |
|---|---|---|
| E1 | 11-02 80.0, 11-03 79.6, 11-04 80.2, 11-05 79.5, (11-06 none), 11-07 79.1 | trend 11-04 **79.9333**, 11-05 **79.8900**, 11-06 **79.8310** (x = 79.3), 11-07 **79.7579** |
| E1 | 11-08 = 82.9 | ref 79.7579; threshold max(2.5, 2.3927) = 2.5; dev +3.1421 → **flagged** |
| E1 excluded | then 11-09 = 79.4 (dev −0.3579, ok) | 11-08 x = 79.25 → **79.7071**; 11-09 → **79.6764** |
| E1 confirmed | 11-08 confirmed, then 11-09 = 79.4 (dev −0.6721, ok) | 11-08 → **80.0721**; 11-09 → **80.0049** |
| E2 | 30 daily weigh-ins of 80.0 (11-01..11-30), then 12-22 = 76.8 | dev −3.2 → flagged → confirmed → 22 interpolated steps → trend(12-22) = **77.9802**; 12-23 = 76.7 → dev −1.2802 → **accepted without asking** |
| E2b | Same, but daily: 12-01 = 76.8 confirmed | trend **79.68**; 12-02 = 76.8 → dev −2.88 → flagged again. A real overnight drop > 2.5 kg asks once more (one tap); this is rare |
| E3 | No trend; profile 80.0; first weigh-in 70.5 | dev −9.5 → flagged ("khác nhiều so với cân nặng trong hồ sơ"); after confirm, the next 71.0 is checked against mean(70.5) → ok |
| E4 | Ramp −0.05 kg/day from 80.00 on 11-02 (true **−0.35 kg/wk**) | displayed rate 11-18 **−0.196**, 11-25 **−0.276**, 12-02 **−0.315**, 12-16 **−0.342** kg/wk |

E4 is why the controller regresses raw weights (research A3/A4).

---

## 7. Task 5: projection band (honest, no single-date promise)

**Inputs**
- W0 = current EMA trend.
- E = current maintenance belief.
- T = this week's target.
- t = weeks ahead.

**Formulas**

```
r_plan = 100 × 7 × (T − E) / (RHO × W0)          // %BW/wk; equals r_eff when nothing binds,
                                                  // and is the honest slower rate when a cap/floor binds
c(t)   = W0 × (1 + r_plan/100)^t                  // goal-rate compounding, consistent with b recomputed weekly from W
h(t)   = 1.0 + 0.16 × t   (kg)
band   = [c(t) − h(t), c(t) + h(t)], at t = 4, 8, 12 only;  lose: c(t) = max(c(t), 18.5 × H_m²)
```

**Where the band width comes from**
- **1.0 kg** covers water and glycogen: 3–4 g water per g glycogen, so 1–2 kg swings [32]; day-to-day ~0.5 kg [8].
- **0.16 kg/wk** is Hall & Chow's 180 kcal/day SD of an intake-change estimate from 28 daily weigh-ins [8], converted with ρ: 180/7,700 × 7 = 0.164. It is how far the realised rate can be off while the loop is still learning.
- The two are summed linearly rather than in quadrature, which is conservative.

**Horizon cap at 12 weeks**
- Static ρ arithmetic over-predicts long-term change (Thomas 2013 [42]).
- A new steady state has a ~1-year half-time [41].
- Research calls anything beyond 6 months illustrative.

**When the band is shown**
- Only after the **first evaluation in the current epoch that computed Ê**, with status `adjusted` or `on_track` (both update E).
- Before that, show the goal rate in words only, for example "mục tiêu −0,5 %/tuần ≈ −0,4 kg/tuần; app cần ~3 tuần cân để dự báo".
- Hidden under `noCalorieDeficit`, and when there is no trend.

**No date, ever.**
- `profiles` has no target-weight field, so "ngày đạt X kg" cannot exist.
- Copy pattern: "Nếu bám chỉ tiêu, sau 8 tuần cân nặng xu hướng có thể ở khoảng 74,3–78,9 kg."

**Examples (kg, lower / central / upper)**

| ID | Inputs | 4 weeks | 8 weeks | 12 weeks |
|---|---|---|---|---|
| P1 | A at 11-23: W0 79.78, T 2240, E 2681 → r_plan −0.5025 | 76.5 / 78.2 / 79.8 | 74.3 / 76.6 / 78.9 | 72.2 / 75.1 / 78.0 |
| P2 | T2: W0 48, T 1200 (floor), E 1494 → r_plan −0.557 | 45.3 / 46.9 / 48.6 | 43.6 / 45.9 / 48.2 | 42.0 / 44.9 / 47.8 |
| P3 | Recomp: W0 80, r 0 | 78.4 / 80.0 / 81.6 | 77.7 / 80.0 / 82.3 | 77.1 / 80.0 / 82.9 |
| P4 | T5: W0 60, T 2880, E 2553 → +0.495 | 59.6 / 61.2 / 62.8 | 60.1 / 62.4 / 64.7 | 60.7 / 63.7 / 66.6 |

P2: BMI 18.5 at 148 cm is 40.52 kg, so the floor on c(t) is not reached.

---

## 8. BMI, WHtR and measurement

**BMI**
- `BMI = W / H_m²`, with W from the trend, else the latest weigh-in, else the profile.
- Shown with 1 decimal, and **classified on the 1-decimal value** so the label matches what is shown.
- Bands (Bộ Y tế 2022, via Tran 2026 [124]): < 18.5 thiếu cân; < 23 bình thường; < 25 thừa cân; ≥ 25 béo phì.
- Show only these 4 bands; the grade II boundary is unverified.
- The WHO Asian 23/27.5/32.5/37.5 values are action points, not labels.

**WHtR**
- `WHtR = waist_cm / height_cm` from the latest waist, shown with 2 decimals.
- NICE bands [125]: 0.40–0.49 healthy, 0.50–0.59 increased, ≥ 0.60 high. Copy: "nên dưới 0,5".
- Optional note on the Vietnamese metabolic-risk cut-offs: 0.53 (male) / 0.51 (female) [126].

**Measurement**
- The waist protocol copy comes from research §4.6 (fixed site, morning, after exhaling, twice and averaged).
- The check-in asks for a new waist only when the last one is ≥ 14 days old.
- Tiến độ shows waist, weight trend and WHtR, never "%BF change". Changes are compared over ≥ 8–12 weeks.

**Tone**
- Neutral labels, no red, and the hide-numbers toggle from spec §8.7 on every new number-heavy screen.

---

## 9. Evidence map for the "Vì sao?" cards (DOI only, as in the research 02 reference list)

| Rule (suggested id) | Sources (strength) |
|---|---|
| `energy.rmr` | Mifflin 1990 `10.1093/ajcn/51.2.241` (strong); Frankenfield 2005 `10.1016/j.jada.2005.02.005` (strong); Henry 2005 `10.1079/phn2005801` (moderate); Ganpule 2007 `10.1038/sj.ejcn.1602645` (moderate); O'Neill 2023 `10.1007/s40279-023-01896-z` (moderate); Nhung 2005 `10.1038/sj.ejcn.1602199` (moderate) |
| `energy.pal` | NNR 2023 `10.29219/fnr.v67.10233` (moderate); Herrmann 2024 Compendium `10.1016/j.jshs.2023.10.010` (moderate); Hall & Chow 2011 `10.3945/ajcn.111.014399` (moderate). FAO 2004 has no DOI and may appear in body text only |
| `energy.no_activity_kcal` | Lambe 2026 `10.1038/s41746-025-02238-1` (moderate); Careau 2021 `10.1016/j.cub.2021.08.016` (moderate) |
| `energy.rate` | Helms 2014 `10.1186/1550-2783-11-20` (moderate); Garthe 2011 `10.1123/ijsnem.21.2.97` (moderate); Murphy & Koehler 2022 `10.1111/sms.14075` (moderate); Jensen 2014 `10.1161/01.cir.0000437739.71477.ee` (strong); Iraki 2019 `10.3390/sports7070154` (weak); Helms 2023 `10.1186/s40798-023-00651-y` (weak) |
| `energy.floor` and `energy.caps` | Jensen 2014 (above; the floor use is heuristic); Aragon 2026 ISSN `10.1080/15502783.2026.2740266` (moderate); clamp values heuristic |
| `energy.weekly_adjust` and `energy.calibrating` | Hall & Chow 2011 (moderate); Sanghvi 2015 `10.3945/ajcn.115.111070` (moderate); Thomas 2013 `10.1038/ijo.2013.51` (moderate); Kreitzman 1992 `10.1093/ajcn/56.1.292S` (moderate); G, ±150 and the dead band are heuristic |
| `weight.trend` and `weight.outlier` | Hall & Chow 2011; Orsama 2014 `10.1159/000356147` (moderate); Kreitzman 1992; α = 0.1 is heuristic (the Hacker's Diet idea has no DOI) |
| `weight.projection` | Hall 2011 Lancet `10.1016/S0140-6736(11)60812-X` (moderate); Thomas 2013; Hall & Chow 2011; the band is heuristic |
| `protein.target` | Morton 2018 `10.1136/bjsports-2017-097608` (strong); Jäger 2017 `10.1186/s12970-017-0177-8` (moderate); Longland 2016 `10.3945/ajcn.115.119339` (moderate); Schoenfeld & Aragon 2018 `10.1186/s12970-018-0215-1` (moderate); KDIGO 2024 `10.1016/j.kint.2023.10.018` (kidney) |
| `macros.split` | Thomas 2016 ACSM/AND/DC `10.1249/MSS.0000000000000852` (strong); Mullins 2021 `10.3390/nu13020519` (moderate). Viện Dinh dưỡng has no DOI and may appear in body text only |
| `body.bmi` and `body.whtr` | Tran 2026 `10.15605/jafes.041.02.5583`; WHO 2004 `10.1016/S0140-6736(03)15268-3`; Sattar 2026 `10.1007/s40618-026-02883-7`; Dang 2022 `10.3390/nu14194024`; Potter 2026 `10.1038/s41430-026-01798-z`. All moderate |
| `safety.*` | Dewey 1998 `10.1093/jn/128.2.386S`; ADA 2026 `10.2337/dc26-S005` (paraphrase only; the licence forbids mining); KDIGO 2024. ACOG CO 548 has no DOI |

---

## 10. Spec amendments, gaps and owner decisions

**Spec amendments (docs task)**
- §7.2: "Thẻ ăn" becomes today's calorie and protein **target** plus "Vì sao?" ("còn lại" and "ghi món" are removed).
- §7.5 and §8.4: deferred.
- §7.6: Part 2 implements only the weight part.
- §7.7:
  - drop "calo trung bình và mức tuân thủ";
  - "TDEE ước tính" becomes "mức duy trì ước tính theo xu hướng cân";
  - computed lazily on Monday.
- §8.1:
  - replace A4 with the §5 controller;
  - PAL 1.4–2.4 (if C2 is accepted);
  - the lean proxy, the mild-deficit number and kidney 0.8;
  - fat 27 % with the NIN note;
  - the low-EA warning becomes the §5.11 triggers.
- §8.5: the plateau alert becomes the controller.
- §11: Recharts becomes inline SVG.
- §12: add weigh-ins, waist history and energy targets.
- §14: new Phần 2 scope. Phần 4 keeps the AI comment, push and plateau.
- §15: the metric "cân ≥ 4 ngày/tuần" replaces "ghi món ≥ 4 ngày/tuần".

**Gaps**
- **Expected gain by level.** Research 02 has only the A6 %BW/wk presets (gain: novice ≤ 0.5, advanced ≤ 0.25). There are no monthly muscle or strength gain figures in the cited sections, so **do not invent them**: source them (research 02 §5, `raw/training-science.md`) or show only the e1RM trend and next target.
- **No DOI** for FAO 2004, Viện Dinh dưỡng, Hacker's Diet, OpenMacro or `bw`. These may appear in body text only.
- **Compendium:** the MET code values are not in the repo.
- **Hide-numbers mode and SCOFF** are not built yet. Spec §8.7 requires hide-numbers on number-heavy screens.

**Owner decisions**
1. PAL_MAX 2.4 (brief) vs 2.1 (spec).
2. Surplus cap 20 % (brief) vs a literal 5–10 % (spec).
3. Automatic 2.4 g/kg for lean users in a deficit (spec), against Viện Dinh dưỡng's ≤ 2 g/kg.
4. Fat 27 % vs the NIN 25 % ceiling.
5. Mild deficit = 0.25 %BW/wk.
6. Kidney → 0.8 g/kg.
