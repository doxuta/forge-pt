# Phần 4: mở rộng thư viện "Vì sao?" lên 100–150 thẻ

Ngày: 2026-10-29. Worktree `part4-habits` (từ main 3ab5877). Tài liệu này chỉ để đọc, không đụng repo.

## Tóm tắt

- **Hiện có 38 thẻ.** Mỗi `RuleId` trong `ALL_RULE_IDS` có một thẻ (`packages/content/src/evidence.ts`, `BY_RULE: Record<RuleId, …>`).
- **Đề xuất thêm 65 thẻ, tổng 103.** Thêm thẻ điều kiện `rir.amrap_calibration` thì thành 104. Danh sách dự phòng ở mục 6 nâng được lên khoảng 110.
  - Nhóm A: 3 thẻ tách từ rule đang giải thích chung chung. Nếu xử lý chững bằng param thay vì tách id (mục 3), còn 1 thẻ và tổng là 101.
  - Nhóm C: 8 rule id của Phần 4.
  - Nhóm B: 54 thẻ kiến thức, lệch về tăng cân/tăng cơ vì đó là mục tiêu của chủ dự án.
- **Lý do không lên 150:** chủ dự án đã nói "làm đơn giản thôi". Thẻ nào cũng phải trả lời một câu hỏi mà chưa thẻ nào trả lời, và phải gắn với một màn hình đang có.
- **Kiểm chứng nguồn:** mọi DOI mới được kiểm ngày 2026-10-29.
  - Crossref: so tiêu đề, tác giả đầu, năm.
  - PubMed: esearch `<doi>[doi]`, rồi esummary xác nhận DOI trong `articleids`.
  - Kết quả thô: `verify/results*.json` cạnh file này.
  - "PMID: không có" nghĩa là Crossref đã xác nhận DOI nhưng bài không nằm trong PubMed. Đây khác với "chưa kiểm chứng được".
  - Không nguồn nào trong danh sách thuộc loại chưa kiểm chứng được. Riêng tài liệu WebKit không có DOI.

## 1. Cách đặt id (quyết định cho người viết plan)

- **Thẻ rule** giữ nguyên kiểu hiện nay.
  - Id nằm trong `ALL_RULE_IDS`, mỗi id một thẻ, khóa `Record<RuleId, …>`.
  - Chỉ thêm vào `ALL_RULE_IDS` những id mà engine hoặc API thật sự phát ra: nhóm A và nhóm C.
- **Thẻ kiến thức** dùng namespace riêng `edu.<chủ đề>.<tên>` (snake_case như rule id).
  - Đặt trong một danh sách `ALL_TOPIC_IDS` / `TopicId` và một map `BY_TOPIC: Record<TopicId, …>` trong `packages/content`.
  - Không thêm vào `ALL_RULE_IDS`: engine không phát ra chúng, và §8.6 tách sẵn `rule_id` khỏi `evidence_ids`.
- **Cách hiện thẻ ít tốn công nhất** (theo quy tắc ponytail):
  - `WhySheet` nhận thêm `topics?: TopicId[]` và hiện chúng dưới tiêu đề "Đọc thêm", sau các thẻ rule.
  - Thẻ kiến thức không có `{param}`, nên `explainTopic(id)` chỉ trả `titleVi/bodyVi/sources`.
  - Màn nào đã có nút "Vì sao?" (TargetCard, NextSessionCard, SetRow, CheckinBlock, Tuần này, Tiến độ) chỉ cần truyền thêm id.
  - Màn chưa có nút được đánh dấu **(cần nút)** trong bảng: WeighInSheet, StreakCard, RestTimer, phần hướng dẫn bài, PainSheet, EmergencyStop, SportLogSheet, Cài đặt, onboarding, InstallHint.
- **Mốc 100 phụ thuộc vào nút mới.**
  - Khoảng 25 thẻ chỉ hiện được khi thêm nút "Vì sao?" mới: các dòng **(cần nút)** ở mục 5, cộng 3 thẻ `push.*` ở Cài đặt.
  - Nếu plan cắt các nút đó cho gọn, tổng còn khoảng 78, dưới mốc 100 mà không ai để ý.
  - Phương án rẻ nhất: một màn "Thư viện Vì sao?" duy nhất trong Cài đặt, liệt kê mọi `TopicId` và hiện bằng `explainTopic`. Một màn thay được mọi nút bị cắt.
  - Không bù số thẻ bằng cách viết thêm thẻ.
- **Lỗ hổng spec, không chặn danh sách này:** §8.6 yêu cầu mỗi thẻ có "tóm tắt tiếng Việt và tiếng Anh". Định dạng hiện tại chỉ có `titleVi/bodyVi`. Người viết plan cần chọn: thêm `bodyEn`, hoặc ghi vào spec rằng bỏ tiếng Anh vì app chỉ có một người dùng nói tiếng Việt.

## 2. Thẻ hiện có cần sửa hoặc bỏ (không tính là thẻ mới)

| Thẻ | Vấn đề | Đề xuất |
|---|---|---|
| `readiness.adjusted` | Phần 3 đã bỏ. `apps/api/src/training/assemble.ts:362` gán cứng `readiness: "green"`, nên engine không bao giờ phát ra rule này. Thẻ vẫn viết "Đèn được tính từ check-in sáng". | Bỏ rule (khỏi `ALL_RULE_IDS`, nhánh amber/red trong `builder.ts`, thẻ, và `apps/api/test/sync.test.ts:264`), hoặc giữ ngủ đông và xóa câu về check-in sáng. Nghiêng về bỏ, vì việc này nằm trong yêu cầu dọn dẹp. Plan cũ đã lưu có thể còn id này; `explain()` đã có nhánh dự phòng "Quy tắc của Forge". |
| `plyo.skipped` | Một câu gộp 6 nguyên nhân, trong đó "đèn hồi phục đỏ" không còn xảy ra. Thẻ không có param cho biết nguyên nhân nào đã chạy. | Không tách thẻ. Thêm param `cause` (`week_cap`, `after_sport`, `moderate_only`, `pain`, `no_equipment`) kèm câu `"Lần này: {cause}."` và ánh xạ trong `show()`. Xóa vế đèn đỏ. |
| `stall.detected` | Có 3 nơi phát ra, đều kèm `step`: `builder.ts:198` (swap), `builder.ts:241` (reduce) và `apps/api/src/routes/week.ts:90` (danh sách chững ở Tuần này). Thẻ không dùng `step` mà giải thích cả ba nhánh. **Lưu ý:** `assemble.ts:268` đọc lịch sử chững bằng cách tìm `ruleId === "stall.detected"` trong reasons của các buổi đã lưu. | Xem nhóm A. Có 2 cách: tách id (phải sửa `assemble.ts:268` để đọc cả id cũ lẫn id mới), hoặc chỉ thêm param. Nghiêng về thêm param. |
| `pain.light` | Có hai nơi phát ra với hai hành động khác nhau. `progression.ts:78` giữ tạ khi đau ≥ 3. `builder.ts:122` bỏ bài vì nhóm cơ đang bị đánh dấu đau. Thẻ dài 9 câu và trộn cả hai. | Tách vế bỏ bài sang `pain.skip_muscle` (nhóm A). `pain.light` giữ đèn giao thông và phần giữ tạ. |
| `screening.see_doctor` | Có trong `ALL_RULE_IDS` nhưng không nơi nào phát ra. Màn `_onboard.bat-dau.an-toan.tsx:145` có nhánh `see_doctor` mà không có nút "Vì sao?". | Gắn nút "Vì sao?" ở nhánh đó. Không cần thẻ mới. |
| `energy.maintenance` | Thân thẻ nhắc phương trình Henry và Ganpule nhưng không trích nguồn. | Thêm Henry 2005 (10.1079/phn2005801, PMID 16277825) và Ganpule 2007 (10.1038/sj.ejcn.1602645, PMID 17299487). |
| `energy.rate` | Con số 7.700 kcal/kg chỉ dựa trên `forge()`. | Thêm Hall 2007 (10.1038/sj.ijo.0803720, PMID 17848938; năng lượng cần cho mỗi kg không cố định). Giữ `forge()`. |
| 11 nguồn của Phần 1 thiếu PMID | PELLAND, ROBINSON, HALPERIN, HELMS, PLOTKIN, REYNOLDS, BELL, BOSQUET, HAUGEN, RIEBE, SILBERNAGEL | Đã kiểm, PMID lần lượt: 41343037, 38970765, 34542869, 29628895, 36199287, 16937972, 37730925, 23347054, 37582807, 26473759, 17307888. |
| Năm trích dẫn | Crossref ghi năm bản online: Pelland 2025, Refalo (JSC 4653) 2023, Maeo (MSSE) 2020, Garthe (EJSS) 2012. Thẻ và báo cáo nghiên cứu dùng năm bản in. | Giữ năm bản in cho thống nhất. Chỉ cần biết vì sao hai nơi lệch nhau. |
| Báo cáo nghiên cứu 02, mục [90] | DOI 10.3390/nu13020519 (Mullins 2021) là bài về đậu và bệnh tim mạch chuyển hóa, không phải nguồn cho "14 g chất xơ mỗi 1.000 kcal". | Không trích bài này cho chất xơ. `macros.split` vẫn dùng THOMAS_2016 + `forge()`, nên không cần sửa thẻ. |

`deload.reactive` vẫn chạy được sau khi bỏ Phần 3. `FinishSheet.tsx` vẫn thu `srpe`, `feeling` và `jointPain`, và `assemble.ts:324-325` đọc chúng. Thẻ không cần sửa.

## 3. Nhóm A: tách từ rule đang giải thích chung chung (3 thẻ, thêm vào `ALL_RULE_IDS`)

| Id | Tiêu đề | Nơi phát ra / màn | Nguồn (DOI · PMID · độ mạnh) | Ý chính |
|---|---|---|---|---|
| `stall.reduce` | Bài chững: giảm tạ rồi tập lên lại | `builder.ts:241` (`step: reduce`); thẻ bài ở NextSessionCard và SetRow | Grgic 2020 · 10.1186/s40798-020-00260-z · 32681399 · moderate; `forge("giảm 10% khi chững lần đầu")` | e1RM tăng dưới 1% qua 3 lần tập. Đo lại lệch khoảng 4%, nên lùi 10% rồi tập lên lại. |
| `stall.swap` | Bài vẫn chững: đổi biến thể | `builder.ts:198` (`step: swap`); SetRow | Kassiano 2022 · 10.1519/JSC.0000000000004258 · 35438660 · moderate; Haugen 2023 · 10.1186/s13102-023-00713-4 · 37582807 · moderate | Thay đổi bài có chủ đích có thể hợp với một số vùng cơ. Đổi bài ngẫu nhiên thì không giúp gì. Sức mạnh gắn với từng bài, nên Forge tính lại tạ. |
| `pain.skip_muscle` | Bỏ bài vì nhóm cơ đang đau | `builder.ts:122` (`{muscle}`); NextSessionCard | Silbernagel 2007 · 10.1177/0363546506298279 · 17307888 · moderate; `forge("đánh dấu nhóm cơ 7 ngày khi đau > 5")` | Nhóm cơ bị đánh dấu trong 7 ngày và không còn bài thay thế, nên phần đó bị bỏ. Đây không phải lệnh nghỉ hẳn. |

**Hai cách xử lý `stall.reduce` / `stall.swap`, plan chọn một:**

- **Cách 1: tách id** (như bảng trên, tổng 103).
  - Cả 3 nơi phát ra (`builder.ts:198`, `builder.ts:241`, `week.ts:90`) đổi sang id mới.
  - `assemble.ts:268` phải nhận cả `stall.detected` (buổi cũ đã lưu) lẫn hai id mới. Nếu không, lịch sử "đã giảm tạ lần trước" bị mất và bài chững sẽ giảm tạ mãi, không bao giờ đổi bài.
- **Cách 2: giữ id, thêm param** (nghiêng về cách này; 2 thẻ trên không thành thẻ mới, tổng 101).
  - Giữ `step` cho lịch sử, thêm một param riêng cho mỗi nhánh, ví dụ `reducePct: 10` hoặc `swapped: 1`.
  - Thẻ `stall.detected` có câu riêng cho mỗi param, và cơ chế bỏ câu thiếu param tự lọc nhánh.
  - Hai nguồn ở trên (Kassiano 2022 cho nhánh đổi bài) chuyển thành nguồn của `stall.detected`.

`pain.skip_muscle` không vướng lịch sử: `assemble.ts` không đọc `pain.light` từ các buổi đã lưu. Tách id là an toàn.

Không tách các rule sau, vì param hiện có cùng cơ chế bỏ câu đã đủ: `plyo.skipped` (thêm param `cause`), `calibration.first_set`, `energy.rate`, `checkin.intake`, `checkin.weekly_adjust`, `break.return`, `time.boxed`.

## 4. Nhóm C: rule id của Phần 4 (8 thẻ, cộng 1 thẻ điều kiện)

Code Phần 4 chưa có, nên chưa nơi nào phát ra các id này. Quy tắc ở mục 1 vẫn áp dụng:

- Một id chỉ vào `ALL_RULE_IDS` khi plan Phần 4 cho engine hoặc API trả về một `Reason` mang id đó.
- Nếu không, thẻ chuyển thành `edu.*` với cùng nội dung và nguồn. Ví dụ: thông báo đẩy không có màn "Vì sao?", và Cài đặt chỉ hiện thẻ tĩnh.
- Bảng dưới ghi nơi dự kiến phát ra để plan kiểm lại.

| Id | Dự kiến phát ra | Rule hay `edu.*` |
|---|---|---|
| `checkin.ai_comment` | `apps/api/src/routes/week.ts`, kèm khối nhận xét tuần | rule: API trả `Reason` cùng nhận xét |
| `push.weigh_in`, `push.training_day`, `push.weekly_checkin` | Bộ lập lịch push phía API | rule nếu payload hoặc Cài đặt trả `Reason`; nếu không thì là `edu.reminder.*` |
| `habit.if_then` | Màn và API kế hoạch nếu… thì… | rule nếu Hôm nay hiện kế hoạch kèm `Reason`; nếu không thì là `edu.habit.if_then` |
| `habit.missed_once`, `habit.never_miss_twice` | Engine/API tính ngày tập bị lỡ (Hôm nay, `/api/stats`) | rule |
| `habit.minimum_session` | Builder khi cắt buổi xuống mức tối thiểu | rule, nếu plan giữ "ngày tối thiểu" |
| `rir.amrap_calibration` | Builder đánh dấu hiệp AMRAP | rule, chỉ khi plan làm AMRAP |

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `checkin.ai_comment` | Nhận xét tuần do AI viết | CheckinBlock ở Tuần này (nút có sẵn) | Merrill 2026, Nat Commun · 10.1038/s41467-025-67922-y · 41526380 · moderate; Michie 2009, Health Psychol · 10.1037/a0016136 · 19916637 · moderate | Mọi con số do engine tính, có test. AI chỉ diễn đạt lại bằng lời. PHIA cho thấy LLM tự tính trong câu chữ đúng khoảng 22%, còn khi chạy code thì đúng 74–84%. Phản hồi về tiến độ, ghép với tự theo dõi, là kỹ thuật thay đổi hành vi có hiệu quả. Câu có `{…}` để nói: AI lỗi thì mọi thay đổi vẫn áp dụng, chỉ thiếu phần nhận xét. |
| `push.weigh_in` | Nhắc cân buổi sáng | Thông báo 07:00 và Cài đặt **(cần nút)** | Zheng 2014, Obesity · 10.1002/oby.20946 · 25521523 · moderate; Fry & Neff 2009, JMIR · 10.2196/jmir.1138 · 19632970 · moderate | Chỉ nhắc khi hôm đó chưa cân. Cân đều giúp cân xu hướng ổn định. Phần lớn nghiên cứu cho thấy lời nhắc định kỳ có tác dụng. |
| `push.training_day` | Nhắc ngày tập | Thông báo và Cài đặt **(cần nút)** | Fry & Neff 2009 (như trên); Klasnja 2019, Ann Behav Med · 10.1093/abm/kay067 · 30192907 · weak | Chỉ nhắc vào ngày kế hoạch tuần có buổi tập. Tác dụng của lời nhắc giảm dần theo thời gian, nên Forge nhắc ít. |
| `push.weekly_checkin` | Nhắc check-in tuần | Thông báo sáng thứ Hai và Cài đặt **(cần nút)** | Michie 2009 (như trên); Michie 2013, Ann Behav Med · 10.1007/s12160-013-9486-6 · 23512568 · moderate | Chỉ nhắc khi câu hỏi "ăn so với chỉ tiêu" hoặc nhận xét tuần đã sẵn sàng. Xem lại mục tiêu và nhận phản hồi là các kỹ thuật BCT 1.5 và 2.2. |
| `habit.if_then` | Kế hoạch "nếu… thì…" | Màn tạo kế hoạch (Phần 4) và Hôm nay | Silva 2018, PLoS One · 10.1371/journal.pone.0206294 · 30427874 · moderate; Gollwitzer & Sheeran 2006, Adv Exp Soc Psychol · 10.1016/S0065-2601(06)38002-1 · PMID: không có · moderate | Kế hoạch gắn hành động với một tình huống cụ thể làm tăng mức vận động. Silva 2018 tính hiệu ứng gộp 0,25 (KTC 95% 0,05–0,45) ở nhóm có củng cố kế hoạch. |
| `habit.missed_once` | Lỡ một buổi: không sao | Hôm nay, sau một ngày tập bị lỡ | Lally 2010, Eur J Soc Psychol · 10.1002/ejsp.674 · PMID: không có · weak; Anderberg 2025, Body Image · 10.1016/j.bodyim.2024.101836 · 39671845 · weak | Lỡ một lần không làm hỏng quá trình hình thành thói quen. Cảm giác tội lỗi và áp lực từ app có hại. Vì vậy Forge không phạt và không có "ngày đỏ". |
| `habit.never_miss_twice` | Đừng bỏ 2 lần liền | Hôm nay và thông báo ngày tập sau một lần lỡ | Lally 2010 (như trên); Kaushal & Rhodes 2015, J Behav Med · 10.1007/s10865-015-9640-7 · 25851609 · weak | Một lần lỡ không sao, nhưng lỡ liên tiếp thì thói quen dễ đứt. Người mới vào phòng gym tập khoảng 4 buổi/tuần trong 6 tuần thì hình thành thói quen. |
| `habit.minimum_session` | Buổi tối thiểu vẫn được tính | NextSessionCard (nút có sẵn) | Iversen 2021, Sports Med · 10.1007/s40279-021-01490-1 · 34125411 · moderate; `forge("buổi 20–25 phút vẫn tính")` | Liều tập nhỏ vẫn giữ và tăng được sức mạnh. Hôm bận, tập ngắn còn hơn bỏ, và giữ được nguyên tắc "không bỏ 2 lần liền". Chỉ làm khi plan giữ mục "ngày tối thiểu" của §7.9. |
| *(điều kiện)* `rir.amrap_calibration` | Hiệp hiệu chỉnh RIR | SetRow (nút có sẵn) | Halperin 2022 · 10.1007/s40279-021-01559-x · 34542869 · moderate; Refalo 2023/2024, JSCR · 10.1519/JSC.0000000000004653 · 37967832 · weak | Chỉ thêm khi plan làm AMRAP. Người tập đoán thiếu khoảng 1 lần nhưng mỗi người lệch một kiểu. Mỗi 3–4 tuần, hiệp cuối của 1 bài nhóm C (máy hoặc đơn khớp) làm tới hết sức kỹ thuật. **Không bao giờ AMRAP bài nhóm A.** |

Ghi chú về AMRAP:
- Báo cáo nghiên cứu 02 đã thiết kế sẵn: bias tính bằng EWMA, kẹp ±3, chỉ dùng bài nhóm C (`docs/research/02-thuat-toan-dua-tren-bang-chung.md:462`).
- Chi phí thấp: một hiệp mỗi 3–4 tuần và một số bias cho mỗi người.
- Chưa có nghiên cứu nào cho thấy hiệu chỉnh kiểu này làm kết quả tập tốt hơn. Bằng chứng chỉ cho thấy độ lệch RIR khác nhau nhiều giữa các người (Halperin: I² 97,9%).
- Việc làm hay không là quyết định của plan. Thẻ này không tính vào mốc 100.

## 5. Nhóm B: thẻ kiến thức (54 thẻ, namespace `edu.*`)

Viết thân thẻ thì kiểm lại từng con số với abstract. Cột "Ý chính" chỉ là hướng nội dung, không phải câu chữ cuối.

### 5.1 Kỹ thuật và an toàn (9)

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `edu.technique.full_rom` | Tập hết biên độ | Phần hướng dẫn bài ở màn tập **(cần nút)** | Wolf 2023, Int J Strength Cond · 10.47206/ijsc.v3i1.182 · PMID: không có · moderate; Varovic 2025, Int J Sports Med · 10.1055/a-2615-4935 · 40570881 · weak | Hết biên độ cho kết quả bằng hoặc tốt hơn tập nửa biên độ. Biên độ một phần ở đoạn cơ dài có thể tương đương. |
| `edu.technique.long_length` | Bài nhấn đoạn cơ dài | Bài có `longLengthBias: true` (21 bài) **(cần nút)** | Maeo 2021, MSSE · 10.1249/MSS.0000000000002523 · 33009197 · weak; Maeo 2023, Eur J Sport Sci · 10.1080/17461391.2022.2100279 · 35819335 · weak | Cuộn đùi ngồi làm đùi sau to hơn cuộn đùi nằm. Duỗi tay sau qua đầu làm tay sau to hơn. Kassiano 2023 (bắp chân; 10.1519/JSC.0000000000004460, PMID 37015016, đã kiểm) chỉ thay một nguồn trên nếu muốn nói về bài bắp chân. |
| `edu.technique.squat_depth` | Squat sâu tới đâu | Bài nhóm `squat` **(cần nút)** | Kubo 2019, Eur J Appl Physiol · 10.1007/s00421-019-04181-y · 31230110 · weak | Squat sâu tăng mông và đùi trong nhiều hơn squat nửa. Đùi trước tăng tương đương. Xuống sâu tới mức lưng dưới còn thẳng. |
| `edu.technique.tempo` | Tốc độ lên xuống | Phần hướng dẫn bài **(cần nút)** | Schoenfeld 2015, Sports Med · 10.1007/s40279-015-0304-0 · 25601394 · moderate | Mỗi lần lặp dài 0,5–8 giây cho mức tăng cơ tương đương. Chậm quá thì không lợi gì thêm, nên không cần đếm nhịp. |
| `edu.technique.warmup` | Khởi động và hiệp làm nóng | Bài đầu buổi ở màn tập **(cần nút)** | Fradkin 2010, JSCR · 10.1519/JSC.0b013e3181c643a0 · 19996770 · moderate; `forge("1–3 hiệp làm nóng nhẹ dần trước bài chính")` | Khởi động cải thiện hiệu suất ở phần lớn chỉ số được đo. Số hiệp làm nóng là ngưỡng Forge tự đặt. |
| `edu.technique.unilateral` | Bài một bên | Bài có `unilateral: true` (23 bài) **(cần nút)** | Kassiano 2025, Sports Med · 10.1007/s40279-024-02169-z · 39794667 · moderate | Bài một bên và hai bên tăng cơ tương đương. Sức mạnh tăng theo đúng kiểu bài đã tập. |
| `edu.safety.injury_risk` | Tập tạ có dễ chấn thương? | Onboarding Phòng gym **(cần nút)**; EmergencyStop | Keogh & Winwood 2017, Sports Med · 10.1007/s40279-016-0575-0 · 27328853 · moderate | Tỉ lệ chấn thương trong các môn tạ thấp tính theo giờ tập. Hay gặp ở vai, lưng dưới và gối. Kiểm số liệu với abstract trước khi viết. |
| `edu.safety.pain_during` | Hơi đau khi tập có phải dừng? | PainSheet **(cần nút)** | Smith 2017, Br J Sports Med · 10.1136/bjsports-2016-097383 · 28596288 · moderate | Với đau cơ xương mạn tính, tập có cho phép đau nhẹ không kém, ngắn hạn còn hơi tốt hơn. Đây là lý do của đèn vàng. |
| `edu.safety.emergency_stop` | Khi nào bấm dừng khẩn cấp | EmergencyStop **(cần nút)** | Riebe 2015, MSSE · 10.1249/MSS.0000000000000664 · 26473759 · strong | Đau ngực, khó thở bất thường, chóng mặt hoặc ngất là dấu hiệu cảnh báo theo ACSM. Dừng ngay và gọi 115. |

### 5.2 Chương trình tập (16)

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `edu.training.basics` | Khuyến nghị chung về tập tạ | Onboarding Kinh nghiệm/Lịch **(cần nút)**; Tuần này | Currier 2026 (ACSM), MSSE · 10.1249/MSS.0000000000003897 · 41843416 · strong; Currier 2023, Br J Sports Med · 10.1136/bjsports-2023-106807 · 37414459 · moderate | Kiểu tập tạ nào cũng giúp. Tập nhiều set, 2–3 buổi/tuần, gần mức hết sức là mặc định thực dụng. |
| `edu.training.minimum_days` | Tối thiểu mấy buổi mỗi tuần | Onboarding Lịch **(cần nút)** | Bull 2020 (WHO), Br J Sports Med · 10.1136/bjsports-2020-102955 · 33239350 · strong | Tập tăng cơ cho mọi nhóm cơ lớn ít nhất 2 ngày/tuần. |
| `edu.training.frequency` | Mỗi nhóm cơ mấy lần mỗi tuần | Tuần này (nút có sẵn) | Schoenfeld 2016, Sports Med · 10.1007/s40279-016-0543-8 · 27102172 · moderate; Schoenfeld 2019, J Sports Sci · 10.1080/02640414.2018.1555906 · 30558493 · moderate | Tập 2 lần/tuần tốt hơn 1 lần. Khi tổng set bằng nhau, tần suất ít quan trọng. Vì vậy Forge chia set ra các buổi. |
| `edu.training.load_range` | Nặng hay nhẹ đều tăng cơ | SetRow (nút có sẵn) | Schoenfeld 2017, JSCR · 10.1519/JSC.0000000000002200 · 28834797 · moderate; Lopez 2021, MSSE · 10.1249/MSS.0000000000002585 · 33433148 · moderate | Tạ nhẹ và tạ nặng tăng cơ tương đương nếu tập đủ gần mức hết sức. Sức mạnh tối đa nghiêng về tạ nặng. |
| `edu.training.reps_vary` | Cùng % 1RM nhưng số lần khác nhau | SetRow; `calibration.first_set` | Nuzzo 2024, Sports Med · 10.1007/s40279-023-01937-7 · 37792272 · moderate | Số lần tối đa ở cùng một % 1RM khác nhau theo bài và theo người. Vì vậy Forge chỉnh theo RIR bạn ghi, không theo bảng %. |
| `edu.training.rest` | Nghỉ giữa hiệp bao lâu | RestTimer **(cần nút)** | Schoenfeld 2016, JSCR · 10.1519/JSC.0000000000001272 · 26605807 · weak; Singer 2024, Front Sports Act Living · 10.3389/fspor.2024.1429789 · 39205815 · moderate | Nghỉ trên 60 giây có lợi hơn chút cho tăng cơ. Bài đa khớp nặng nên nghỉ lâu hơn. |
| `edu.training.failure` | Có cần tập tới kiệt sức? | `rir.target` → Đọc thêm | Refalo 2023, Sports Med · 10.1007/s40279-022-01784-y · 36334240 · moderate; Grgic 2022, J Sport Health Sci · 10.1016/j.jshs.2021.01.007 · 33497853 · moderate | Tăng cơ không cần tập tới kiệt sức. Dừng khi còn dư 1–3 lần cho kết quả gần tương đương mà ít mệt hơn. |
| `edu.training.recovery_time` | Cơ cần bao lâu để hồi phục | FinishSheet **(cần nút)**; Tuần này | Morán-Navarro 2017, Eur J Appl Physiol · 10.1007/s00421-017-3725-7 · 28965198 · weak | Tập tới kiệt sức kéo dài hồi phục thêm 24–48 giờ so với dừng sớm hơn. |
| `edu.training.doms` | Đau mỏi cơ hôm sau có phải tập tốt? | FinishSheet và PainSheet **(cần nút)** | Schoenfeld & Contreras 2013, Strength Cond J · 10.1519/SSC.0b013e3182a61820 · PMID: không có · weak | Mỏi cơ hôm sau không đo được mức tăng cơ. Đau khớp mới là thứ cần báo. |
| `edu.rir.how_to_rate` | Cách chọn RIR | Bộ chọn RIR ở SetRow (nút có sẵn) | Zourdos 2016, JSCR · 10.1519/JSC.0000000000001049 · 26049792 · weak; Refalo 2023/2024, JSCR · 10.1519/JSC.0000000000004653 · 37967832 · weak | Tự hỏi "còn đẩy được mấy lần nữa đúng kỹ thuật?". Người đã tập lâu đoán khá sát, chỉ lệch khoảng ±1 lần. |
| `edu.training.periodization` | Có cần chu kỳ phức tạp? | Tuần này (nút có sẵn) | Moesgaard 2022, Sports Med · 10.1007/s40279-021-01636-1 · 35044672 · moderate | Chia chu kỳ giúp sức mạnh một chút, không giúp tăng cơ. Vì vậy Forge giữ giáo án đơn giản. |
| `edu.training.variation` | Có cần đổi bài thường xuyên? | NextSessionCard (nút có sẵn) | Kassiano 2022, JSCR · 10.1519/JSC.0000000000004258 · 35438660 · moderate | Giữ bài để theo dõi được tiến bộ. Chỉ đổi khi chững, đau, thiếu máy hoặc bạn muốn. |
| `edu.volume.upper_limit` | Thêm set mãi có tốt hơn? | `volume.band` → Đọc thêm | Baz-Valle 2022, J Hum Kinet · 10.2478/hukin-2022-0017 · 35291645 · moderate; Räntilä 2026, J Sci Sport Exerc · 10.1007/s42978-026-00387-7 · PMID: không có · weak | Lợi ích giảm dần khi số set tăng. Trên khoảng 20 set/tuần cho một nhóm cơ, bằng chứng chưa rõ. |
| `edu.volume.size_vs_strength` | Thêm set giúp cơ to hơn là khỏe hơn | Tiến độ (nút có sẵn) | Schoenfeld 2019, MSSE · 10.1249/MSS.0000000000001764 · 30153194 · weak | Ở người đã tập, nhiều set hơn làm cơ to hơn nhưng sức mạnh không tăng thêm. |
| `edu.volume.individual` | Mỗi người hợp một mức set khác nhau | Tuần này (nút có sẵn) | Scarpelli 2020, JSCR · 10.1519/JSC.0000000000003558 · 32108724 · weak | Lấy khối lượng mình đang tập làm mốc rồi tăng dần thì tốt hơn áp một con số chung. Dải theo trình độ của Forge là điểm khởi đầu. |
| `edu.deload.not_rest` | Giảm tải chứ không nghỉ hẳn | `deload.scheduled` → Đọc thêm | Coleman 2024, PeerJ · 10.7717/peerj.16777 · 38274324 · weak; Rogerson 2024, Sports Med Open · 10.1186/s40798-024-00691-y · 38499934 · weak | Nghỉ hẳn một tuần không giúp tăng cơ thêm, và có thể làm sức mạnh tăng ít hơn. Người tập lâu thường giảm tải khoảng 1 tuần sau mỗi 4–6 tuần. |

### 5.3 Vận động khác (1)

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `edu.training.cardio` | Có nên chạy, đá bóng khi đang tăng cơ? | SportLogSheet **(cần nút)** | Bull 2020 (như trên) · strong; Schumann 2022, Sports Med · 10.1007/s40279-021-01587-7 · 34757594 · moderate | WHO khuyên 150–300 phút vận động vừa mỗi tuần. Tập sức bền gần như không làm giảm tăng cơ, chỉ làm tốn thêm calo. Forge thấy phần calo đó qua cân. |

### 5.4 Dinh dưỡng, ưu tiên tăng cân (15)

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `edu.gain.surplus_size` | Ăn dư bao nhiêu là vừa | TargetCard (nút có sẵn) | Iraki 2019, Sports · 10.3390/sports7070154 · 31247944 · weak; Slater 2019, Front Nutr · 10.3389/fnut.2019.00131 · 31482093 · weak | Ăn dư vừa phải và tăng chậm (khoảng 0,25–0,5% cân nặng mỗi tuần) giúp hạn chế tăng mỡ. Bằng chứng về mức dư tối ưu còn ít. |
| `edu.gain.fast_gain_fat` | Tăng nhanh thì thêm mỡ | CheckinBlock khi tăng quá nhanh (nút có sẵn) | Garthe 2013, Eur J Sport Sci · 10.1080/17461391.2011.643923 · 23679146 · weak | Ở vận động viên, ăn dư nhiều hơn làm tăng cân và mỡ nhiều hơn, nhưng khối nạc không tăng hơn rõ rệt. |
| `edu.gain.hard_gainer` | Ăn nhiều mà không lên cân | CheckinBlock khi cân đứng yên (nút có sẵn) | Levine 1999, Science · 10.1126/science.283.5399.212 · 9880251 · weak; Careau 2021, Curr Biol · 10.1016/j.cub.2021.08.016 · 34453886 · moderate | Khi ăn dư, có người tự vận động nhiều hơn (NEAT), và mức tăng này khác nhau rất nhiều giữa người với người. Forge học mức duy trì thật của bạn từ cân rồi nâng chỉ tiêu. |
| `edu.gain.first_week_jump` | Tuần đầu cân tăng vọt | `weight.trend` → Đọc thêm | Kreitzman 1992, Am J Clin Nutr · 10.1093/ajcn/56.1.292S · 1615908 · moderate | Ăn nhiều tinh bột hơn thì cơ thể trữ thêm glycogen kèm nước, nên cân tăng nhanh 1–2 kg. Đó chưa phải cơ hay mỡ. |
| `edu.gain.recomp` | Vừa giảm mỡ vừa tăng cơ được không? | Onboarding Mục tiêu **(cần nút)** | Barakat 2020, Strength Cond J · 10.1519/SSC.0000000000000584 · PMID: không có · weak | Người đã tập vẫn có thể giảm mỡ và tăng cơ cùng lúc, nhưng chậm. Muốn tăng cơ nhanh hơn thì ăn dư nhẹ. |
| `edu.energy.rmr_muscular` | Công thức tính sai với người nhiều cơ | `energy.maintenance` → Đọc thêm | Jagim 2018, JSCR · 10.1519/JSC.0000000000002111 · 28682934 · moderate; O'Neill 2023, Sports Med · 10.1007/s40279-023-01896-z · 37632665 · moderate | Các phương trình RMR thường tính thấp mức tiêu hao của người tập. Vì vậy Forge chỉnh theo xu hướng cân. |
| `edu.energy.no_watch_kcal` | Vì sao không cộng calo của đồng hồ | `energy.maintenance` → Đọc thêm | Choe 2025, Physiol Meas · 10.1088/1361-6579/adca82 · 40199339 · moderate; Careau 2021 (như trên) | Calo đồng hồ ước tính lệch nhiều. Cơ thể còn bù lại một phần năng lượng tiêu cho vận động. Cộng vào sẽ đếm trùng. |
| `edu.protein.per_meal` | Mỗi bữa hấp thu được bao nhiêu đạm? | `protein.target` → Đọc thêm | Trommelen 2023, Cell Rep Med · 10.1016/j.xcrm.2023.101324 · 38118410 · weak; Schoenfeld & Aragon 2018, JISSN · 10.1186/s12970-018-0215-1 · 29497353 · weak | Không có trần 25–30 g mỗi bữa. Bữa nhiều đạm vẫn được dùng, chỉ chậm hơn. Chia 3–4 bữa là cách dễ ăn đủ. |
| `edu.protein.timing` | Ăn đạm ngay sau tập? | `protein.target` → Đọc thêm | Schoenfeld 2013, JISSN · 10.1186/1550-2783-10-53 · 24299050 · moderate | Tổng đạm trong ngày quan trọng hơn giờ ăn. Không cần vội uống ngay sau buổi tập. |
| `edu.protein.rice_quality` | Đạm trong cơm có tính không? | `protein.target` → Đọc thêm | Han 2018, Br J Nutr · 10.1017/S0007114518003033 · 30396372 · weak | Ngũ cốc nấu chín có chỉ số chất lượng đạm thấp hơn thịt, cá, trứng, sữa. Cơm vẫn góp đạm, nhưng nên có nguồn động vật hoặc đậu. Lưu ý khi viết: Han 2018 đo 9 loại ngũ cốc nấu chín, phải kiểm gạo có trong đó không. |
| `edu.protein.kidney_healthy` | Ăn nhiều đạm có hại thận? | `protein.target` → Đọc thêm | Devries 2018, J Nutr · 10.1093/jn/nxy197 · 30383278 · moderate | Ở người khỏe, ăn nhiều đạm hơn không làm chức năng thận thay đổi khác so với ăn ít. Có bệnh thận thì theo `safety.limits`. |
| `edu.supplement.creatine` | Creatine | `macros.split` → Đọc thêm | Kreider 2017, JISSN · 10.1186/s12970-017-0173-z · 28615996 · strong | An toàn và hiệu quả ở người khỏe, thường 3–5 g/ngày. Spec §8.7 chỉ cho nhắc creatine, whey và caffeine. |
| `edu.supplement.whey` | Whey có cần không? | `protein.target` → Đọc thêm | Jäger 2017, JISSN · 10.1186/s12970-017-0177-8 · 28642676 · strong | Whey chỉ là một cách tiện để ăn đủ đạm, không bắt buộc. Đồ ăn thường đủ là được. |
| `edu.supplement.caffeine` | Cà phê trước buổi tập | `macros.split` → Đọc thêm | Guest 2021, JISSN · 10.1186/s12970-020-00383-4 · 33388079 · strong | Khoảng 3–6 mg/kg cải thiện hiệu suất. Uống muộn có thể làm khó ngủ. |
| `edu.nutrition.hide_numbers` | Chế độ ẩn số | Nút ẩn số ở Hôm nay và Cài đặt **(cần nút)** | Simpson & Mazzeo 2017, Eat Behav · 10.1016/j.eatbeh.2017.02.002 · 28214452 · weak; Roth 2024, Appetite · 10.1016/j.appet.2024.107610 · 39069082 · moderate | Đếm calo có liên quan tới lo âu về ăn uống ở một số người. Việc cân thì chưa thấy liên quan. Thấy nặng nề thì ẩn số, kế hoạch vẫn chạy. |

### 5.5 Cân và cơ thể (2)

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `edu.weigh.daily_ok` | Cân mỗi ngày có sao không? | WeighInSheet **(cần nút)** | Zheng 2014, Obesity · 10.1002/oby.20946 · 25521523 · moderate; Roth 2024 (như trên) | Cân đều giúp quản lý cân nặng và không làm tăng triệu chứng rối loạn ăn uống. Forge chỉ nhìn cân xu hướng. |
| `edu.body.bmi_muscle` | BMI không phân biệt cơ và mỡ | `body.measures` → Đọc thêm | WHO Expert Consultation 2004, Lancet · 10.1016/S0140-6736(03)15268-3 · 14726171 · strong; Tran 2026 · 10.15605/jafes.041.02.5583 · 42802762 · moderate | Tăng cơ có thể đẩy BMI vào dải "thừa cân" của người châu Á (từ 23). Xem cả vòng eo và tỉ lệ eo/chiều cao. |

### 5.6 Giấc ngủ: chỉ là lời khuyên chung (3)

Forge không đo giấc ngủ vì Phần 3 đã bỏ. Các thẻ này không được ngầm nói là có đo. Gắn vào `stall.detected` → Đọc thêm, nơi thẻ đã viết "Hãy để ý cả giấc ngủ".

| Id | Tiêu đề | Nguồn | Ý chính |
|---|---|---|---|
| `edu.sleep.hours` | Ngủ bao nhiêu là đủ | Watson 2015, Sleep · 10.5665/sleep.4716 · 26039963 · strong | Người lớn nên ngủ ít nhất 7 giờ mỗi đêm. |
| `edu.sleep.muscle` | Thiếu ngủ và cơ bắp | Lamon 2021, Physiol Rep · 10.14814/phy2.14660 · 33400856 · weak; Craven 2022, Sports Med · 10.1007/s40279-022-01706-y · 35708888 · moderate | Thức trắng một đêm làm giảm tổng hợp đạm cơ. Thiếu ngủ cấp làm giảm hiệu suất tập. |
| `edu.sleep.regular` | Giờ ngủ đều | Windred 2023/2024, Sleep · 10.1093/sleep/zsad253 · 37738616 · weak | Ngủ dậy đúng giờ đều đặn gắn với sức khỏe tốt hơn. Đây là nghiên cứu quan sát. |

### 5.7 Thói quen, lời nhắc và AI (8)

| Id | Tiêu đề | Màn | Nguồn | Ý chính |
|---|---|---|---|---|
| `edu.habit.time_to_form` | Bao lâu thì thành thói quen | `habit.never_miss_twice` → Đọc thêm | Lally 2010 (như trên) · weak; Singh 2024, Healthcare · 10.3390/healthcare12232488 · 39685110 · weak | Trung vị khoảng 2 tháng, mỗi người 18–254 ngày, không phải "21 ngày". Lally chỉ được diễn đạt lại, không chép đường cong (vấn đề giấy phép, xem báo cáo 05). |
| `edu.habit.weekly_streak` | Chuỗi tuần đạt mục tiêu | StreakCard **(cần nút)** | Kaushal & Rhodes 2015 (như trên) | Chuỗi đếm theo tuần, không đếm theo ngày. Tuần lỡ thì chuỗi không bị nhắc tới, và không có "khôi phục chuỗi". |
| `edu.habit.coping_plan` | Kế hoạch dự phòng khi bận | Màn kế hoạch nếu… thì… | Sniehotta 2005, Eur J Soc Psychol · 10.1002/ejsp.258 · PMID: không có · weak | Ngoài kế hoạch hành động, nên có kế hoạch cho trở ngại. Ví dụ "nếu tan làm muộn thì tập buổi tối thiểu 20 phút". |
| `edu.habit.tracking_feedback` | Vì sao cân, ghi buổi tập và check-in | Tuần này (nút có sẵn) | Michie 2009 (như trên); Patel 2021, Obesity · 10.1002/oby.23088 · 33624440 · moderate | Tự theo dõi đi cùng mục tiêu và phản hồi hiệu quả hơn tự theo dõi một mình. Đó là vòng cân, tập rồi check-in tuần. |
| `edu.reminder.budget` | Vì sao Forge nhắc ít | Cài đặt thông báo **(cần nút)** | Klasnja 2019 (như trên); Nahum-Shani 2018, Ann Behav Med · 10.1007/s12160-016-9830-8 · 27663578 · moderate | Tác dụng của lời nhắc giảm khi nhắc nhiều. Forge chỉ có 3 loại nhắc và có giờ im lặng. Trần mỗi ngày phải khớp với số plan push chốt: sáng thứ Hai có thể trùng cả nhắc cân, nhắc tập và nhắc check-in, nên "tối đa 2 lần/ngày" của §7.9 cần một quy tắc gộp. |
| `edu.reminder.ios_install` | Muốn nhận thông báo phải thêm vào Màn hình chính | InstallHint và Cài đặt **(cần nút)** | WebKit Blog, "Web Push for Web Apps on iOS and iPadOS" (2023), https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ · tài liệu nhà cung cấp, không có DOI · heuristic. Đã mở lại ngày 2026-10-29 (HTTP 200). Trang xác nhận Web Push cho web app ở Màn hình chính từ iOS 16.4. Ý "chỉ xin quyền sau khi người dùng bấm" lấy từ báo cáo 05 [129], chưa đối chiếu từng câu với trang. | iOS 16.4 trở lên chỉ gửi thông báo cho web app đã được thêm vào Màn hình chính, và chỉ sau khi bạn bấm cho phép. |
| `edu.ai.why_engine` | Vì sao AI không tự tính số | Cài đặt AI **(cần nút)**; `checkin.ai_comment` → Đọc thêm | Merrill 2026 (như trên); Havers 2025, Biol Sport · 10.5114/biolsport.2025.145911 · 40182716 · weak | LLM tính số trong câu chữ hay sai, và giáo án do AI viết thường chung chung. Vì vậy engine tính số, có test, còn AI chỉ viết lời. |
| `edu.ai.data_sent` | AI nhận dữ liệu gì | Cài đặt AI **(cần nút)** | `forge("chỉ gửi số đã tính và các thay đổi của tuần, không gửi ảnh và danh tính")` · heuristic | Đây là chính sách của Forge, không phải bằng chứng khoa học. Nội dung phải khớp với payload thật mà plan Phần 4 chốt. |

## 6. Dự phòng (không tính; thêm nếu muốn khoảng 110 thẻ)

| Id | Nguồn đã kiểm | Lý do chưa đưa vào |
|---|---|---|
| `edu.weigh.weekend` | Orsama 2014, Obes Facts · 10.1159/000356147 · 24504358 | Trùng `weight.trend` (Turicchi). |
| `edu.autoreg.evidence` | Hickmott 2022 · 10.1186/s40798-021-00404-9 · 35038063; Graham & Cleather 2021 · 10.1519/JSC.0000000000003164 · 31009432 | Gần trùng `autoreg.adjust`. Có thể chỉ thêm làm nguồn thứ hai cho thẻ đó. |
| `edu.energy.how_learned` | Sanghvi 2015, AJCN · 10.3945/ajcn.115.111070 · 26040640 | Gần trùng `checkin.weekly_adjust`. Có thể chỉ thêm làm nguồn. |
| `edu.training.time_efficient` | Iversen 2021 (như trên) | Đã dùng cho `habit.minimum_session`. |
| `edu.reminder.prompts_work` | Laranjo 2021, Br J Sports Med · 10.1136/bjsports-2020-102892 · 33355160 | Các thẻ `push.*` đã đủ. |
| `edu.habit.if_then_meta` | Bélanger-Gravel 2013, Health Psychol Rev · 10.1080/17437199.2011.560095 · PMID: không có | Có thể dùng làm nguồn thứ hai cho `habit.if_then` thay Gollwitzer, vì bài này nói riêng về vận động. |

## 7. Phủ các chủ đề được giao

| Chủ đề | Thẻ |
|---|---|
| Kỹ thuật bài tập | `edu.technique.*` (6). Hướng dẫn riêng từng bài vẫn nằm ở `cuesVi` của 114 bài. Không làm thẻ cho từng kiểu chuyển động: ngoài squat (Kubo) không có nguồn riêng cho từng kiểu, nên các thẻ đó sẽ chỉ dựa trên `forge()`. |
| Khối lượng | `volume.band` (có sẵn), `edu.volume.upper_limit`, `edu.volume.size_vs_strength`, `edu.volume.individual`, `edu.training.frequency` |
| RIR | `rir.target`, `calibration.first_set` (có sẵn), `edu.rir.how_to_rate`, `edu.training.failure`, `rir.amrap_calibration` (điều kiện) |
| Tăng tải | Có sẵn `progression.double`, `progression.reps_first`, `progression.decrease`, `autoreg.adjust`, `progress.strength_range`. Thẻ mới gần nhất: `edu.training.load_range`, `edu.training.reps_vary`, `edu.training.periodization`, `edu.training.variation`. Không có thẻ tăng tải mới, vì mọi câu hỏi tăng tải đã có thẻ rule. |
| Giảm tải | `deload.scheduled`, `deload.reactive` (có sẵn), `edu.deload.not_rest` |
| Đạm | `protein.target` (có sẵn), `edu.protein.*` (4), `edu.supplement.whey` |
| Cân bằng năng lượng | Có sẵn `energy.*`, `checkin.*`; mới `edu.gain.*` (5), `edu.energy.*` (2) |
| Cân | `weight.trend`, `checkin.calibrating` (có sẵn), `edu.weigh.daily_ok`, `push.weigh_in` |
| Vòng eo | Có sẵn `body.waist` (cách đo, nhắc đo lại) và `body.measures` (eo/chiều cao). Mới `edu.body.bmi_muscle`. Không có thẻ eo mới vì chưa có nguồn đã kiểm cho "eo khi tăng cân", và thẻ chỉ dựa trên `forge()` thì không đáng làm. |
| Giấc ngủ (lời khuyên chung) | `edu.sleep.*` (3) |
| Thói quen | `edu.habit.time_to_form`, `edu.habit.weekly_streak`, `edu.habit.tracking_feedback` |
| Nếu… thì… | `habit.if_then`, `edu.habit.coping_plan` |
| Không bỏ 2 lần liền | `habit.missed_once`, `habit.never_miss_twice`, `habit.minimum_session` |
| Lời nhắc | `push.*` (3), `edu.reminder.budget`, `edu.reminder.ios_install` |
| Nhận xét AI tuần | `checkin.ai_comment`, `edu.ai.why_engine`, `edu.ai.data_sent` |

## 8. Tổng đếm

| Nhóm | Số thẻ |
|---|---|
| Hiện có (`ALL_RULE_IDS`) | 38 |
| A: tách rule | 3 |
| C: Phần 4 | 8 |
| B: `edu.*` | 54 (kỹ thuật và an toàn 9, chương trình 16, vận động khác 1, dinh dưỡng 15, cân và cơ thể 2, ngủ 3, thói quen/nhắc/AI 8) |
| **Tổng** | **103** (104 nếu có `rir.amrap_calibration`) |
| Nếu xử lý chững bằng param (cách 2) | 101 |
| Nếu bỏ `readiness.adjusted` | trừ thêm 1 (102, hoặc 100 với cách 2) |
| Nếu cắt hết các nút mới và không làm màn "Thư viện Vì sao?" | khoảng 78 thẻ hiện được trong app (dưới mốc 100) |

Thẻ chỉ có nguồn `forge()`: 1 (`edu.ai.data_sent`). Thẻ có nguồn không DOI: 1 (`edu.reminder.ios_install`).

Nguồn có DOI nhưng không có trong PubMed (đã có trên Crossref): Lally 2010, Gollwitzer & Sheeran 2006, Sniehotta 2005, Wolf 2023, Räntilä 2026, Barakat 2020, Schoenfeld & Contreras 2013, Bélanger-Gravel 2013.

Mọi DOI đều đã kiểm trên Crossref. Ngoại lệ:
- Tài liệu WebKit không có DOI. Trang mở được, nhưng mới đối chiếu một phần (xem `edu.reminder.ios_install`).
- Một số con số ở cột "Ý chính" của nguồn mới (Keogh, Coleman, Levine, Kaushal, Han 2018) mới chỉ kiểm qua tiêu đề. Cần đối chiếu với abstract trước khi viết thân thẻ.
