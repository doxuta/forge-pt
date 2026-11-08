# Forge — Phụ lục: kho món Việt, tìm bằng AI, plyometrics và core

- Ngày: 2026-11-08
- Trạng thái: đặc tả để làm, chia 5 đợt, mỗi đợt deploy được riêng (§2).
- Yêu cầu chủ app: "món ăn việt các thứ vẫn ít quá, thêm chức năng search bằng AI hoặc thêm vào kho món ăn đi, bài tập vẫn không thấy plyometrics và core, nghiên cứu và làm thêm đi, nghiên cứu xong làm luôn không cần đưa tôi duyệt".
- Nghiên cứu, kèm bản kiểm chứng đối kháng: `~/.cache/forge-food/research/` (`completeness-critic.txt`, `code-food.txt`, `code-exercises.txt`, `dish-inventory.*`, `food-sources.*`, `ai-food-search.*`, `plyometrics.*`, `plyo-candidates.json`, `core.*`, `core-candidates.json`, và `*.verify.json`).
- Thứ tự tin cậy khi mâu thuẫn: đặc tả này, rồi `*.verify.json`, rồi báo cáo gốc. `code-food.txt` và `code-exercises.txt` KHÔNG có người kiểm: mọi file:line trong đó phải đọc lại trước khi dựa vào.

## 1. Vì sao chủ app thấy ít

**Bài tập.** Không phải vì thiếu bài. Builder thật, profile của chủ app (intermediate, gain, ulppl5, 60 phút, đủ dụng cụ): đúng 1 bài nhảy (box-jump 2×3-5) và 1 bài bụng (cable-crunch 3×10-20), chỉ ở lower và legs, tuần nào cũng vậy. Có sáu nguyên nhân: chọn theo rank không xoay (`builder.ts`, `assemble.ts` chỉ giữ swap và stall); nhát cắt đầu của time box bỏ bài nhảy thứ hai và cắt set; bụng chỉ nằm trong slot lower; danh sách đổi bài dừng ở 3; `reps [3,5]` viết cứng; và thẻ buổi không nêu tên bài (`NextSessionCard` chỉ hiện số bài, phút, nhóm cơ). Thêm bài mà không sửa mấy chỗ này thì màn hình không đổi.

**Món ăn.** 221 món. Khi ô trống không hiện gì. Tìm chỉ ra 8 dòng. "bánh" không ra bánh mì, "cá" ra Canh bún, "trà" ra Cơm trắng. AI nằm sau một icon micro 32 px chỉ hiện khi đã gõ. Món AI hoặc tự nhập chỉ còn là chip trong 30 ngày.

## 2. Các đợt

Mỗi đợt có review độc lập, chạy đủ test, xem trên sim, rồi backup, deploy, push. Hai luồng chạy song song trong hai worktree và không đụng file của nhau.

| Đợt | Luồng | Nội dung |
|---|---|---|
| E1 | bài tập | Hiện plyo và core bằng 14 bài có sẵn: nêu tên, đổi bài, xoay, core fill, sửa nhát cắt |
| F1 | món ăn | Xếp hạng, shortlist, hàng "Tìm bằng AI", chip nhóm, "Món của bạn" |
| F2 | món ăn | Lô A (243 món), rồi lô B (904 món) sau script kiểm |
| E2 | bài tập | Bài mới, đơn vị giây, dụng cụ mới, migration 0019, trang Kho bài tập |
| E3 | bài tập | Plyo thân trên ở push và pull, kèm sửa khớp |

F2 cần F1. E2 cần E1. E3 cần E2.

## 3. Quyết định đã chốt

### Chung

- Mọi số là ước tính offline. Không agent nào gọi endpoint AI trong lúc build. Tối đa 5 lần gọi thật, một agent, sau khi deploy (§5.5).
- Migration: chỉ có `0019` (dữ liệu dụng cụ, đợt E2). Bảng `food_ai_estimates` bị cắt, xem §5.6. `when` của journal phải lớn hơn `1793761533669`.
- `reviewed:false` cho mọi bài mới, `verified:false` và `FOOD_ESTIMATE_SOURCE` cho mọi món mới. `foods.test.ts` và schema giữ nguyên hai ràng buộc đó.
- Không đổi id cũ, không đổi đơn vị của id cũ, không đổi số của 221 món cũ, không đổi `defaultRank` của 14 bài cũ.

### Những đề xuất của nghiên cứu bị bỏ (đã bị người kiểm bác)

- Chuyển `tỏi, cổ, roi, an, anh, vua` từ FILLER sang TONELESS: làm "ăn cơm" ra Cơm gà Hội An. Giữ FILLER, chỉ giữ từ khi gõ đúng dấu hoặc đúng cụm.
- Nới alias thành duy nhất theo NFC: làm "bò kho" ra Khô bò. Test `never repeats a search label` giữ nguyên.
- Miễn trừ `BACK_FRIENDLY`: khóa chỉ áp cho đau mới, nhóm mà các nghiên cứu không xét. Giữ khóa như hiện tại.
- Luật 120 giây cho bài skill 3: làm legs tụt còn 1×2. Mọi bài plyo nghỉ 60 giây.
- Xoay 2 tuần: double progression chạy 0 lần với bài có tạ. Dùng cửa sổ 4 tuần.
- Lý do bỏ Russian twist vì "xoắn cộng gập": bicycle crunch cùng cơ chế, nên xử như nhau (§4.4).
- Bảng `recipe`, trường `basis`, gắn `verified:true` cho 27 món, nhờ chủ app cân cơm: không làm đợt này.
- Không lấy tendon, ACL, xương, giảm mỡ bụng làm lý do trên thẻ kiến thức.

## 4. Bài tập

### 4.1 Nêu tên (E1)

- Thẻ buổi (`NextSessionCard`, `PlanCard`) có hai dòng chữ thật: `Plyometrics: <tên bài>, <tên bài>` và `Core: <tên bài>, ...`. Không có bài nào thì không hiện dòng đó.
- Tab Tuần có cùng hai dòng, kèm tổng số lần chạm plyo của tuần.
- Mọi chuỗi mới qua `t()`, có bản tiếng Anh.

### 4.2 Đổi bài (E1)

- Danh sách đổi bài của plyo và core hiện toàn bộ bài hợp lệ, không dừng ở 3. `SwapSheet` được bọc scroller (Konsta sheet là overflow-hidden).
- Bài core đổi được cho nhau kể cả khác primary. Đổi bài vẫn thắng xoay.

### 4.3 Xoay (E1)

- Một helper duy nhất cho plyo và core, cửa sổ 4 tuần (`FOCUS.minBlockWeeks`), đặt trong `assemble.ts` sau bước keep, áp cho item chưa được chọn tay. `builder` không thêm input.
- Trong một tuần, các slot lấy bài khác nhau khi đủ bài. Bài thân người xếp trước bài cần đồ.
- Rank cũ không đổi. Bài mới từ rank sau bài cũ (core 9+, plyo 7+).

### 4.4 Liều và thời gian (E1)

- `REST_SEC.plyometric` 60 giây, thời gian làm 20 giây một set, một lần chuyển mỗi block.
- Khối lower: hai bài nhảy thật. Thang cắt: 2×3, 2×2, rồi 1×2 giữ bài nhảy (không phải `firstPlyo`), rồi phụ và thứ cấp như hôm nay, cuối cùng mới bỏ hẳn. Tính lại được: 60 phút còn lower 58, legs 60, không mất set tạ nào, 30-50 lần chạm một tuần.
- Reps đọc từ `ex.repRange` trong `plan()` và `sessionView.ts`, bỏ `[3,5]`.
- Cấp độ: lọc theo `skill`. Novice skill 1, intermediate tới 2, advanced tất cả. `squat-jump` và `pogo-hops` đã skill 1 nên novice luôn có bài nhảy, người mới được squat-jump thay box-jump.
- Mở khóa skill 3 cho intermediate sau 12 buổi có bài nhảy, nếu đếm được từ history có sẵn với một truy vấn đơn giản; nếu không thì ghi comment `ponytail:` và để advanced mới có skill 3.
- 2 buổi nhảy lower một tuần là hiện trạng, giữ nguyên. Thêm giãn cách 48 giờ giữa hai buổi.
- Chặn: `moderateOnly` như hiện tại. Mang thai hoặc cho con bú: không có khối (mới, phán đoán). BMI từ 30 hoặc từ 100 kg: chỉ skill 1. Tuổi từ 50: tới skill 2. Chỉ làm những chặn có sẵn dữ liệu ở `assemble.ts`.
- Plyo vẫn không tính vào volume.

**Core fill.** Bước dùng phút dư, chạy sau time box và focus, giống Step 6a. Không chèn item vào template. Item có `fill`, giảm tới 1 set rồi bỏ, không báo `time.boxed`, `neutralInput` bỏ fill. Slot: push và pull, cộng upper từ 75 phút. Lower và legs giữ 3 set như hiện tại. Thứ tự phút: bài chính, focus, plyo lower, core fill, plyo thân trên.

Mục tiêu đo bằng `buildSession` thật (ulppl5, intermediate, gain, 60 phút): abs 10-12 set xếp lịch khi không focus, 45 phút vẫn 4 set như hôm nay, không buổi nào quá 60 phút, không mất set tạ nào. Đây là set xếp lịch, không phải set gần kiệt. Không viết "bắt buộc" hay "cần thiết" trên thẻ: Hernández-Belmonte 2023 thấy cơ thẳng bụng tăng mà không có bài bụng trong danh sách. Lý do là chủ app yêu cầu và đa dạng.

Hai bài gập cách nhau hơn 48 giờ. Bicycle crunch và Russian twist cùng xử lý: chỉ hiện ở đổi bài, không xếp lịch, trần 3×20.

Bird-dog và dead-bug giữ abs ở primary vì schema bắt buộc có cơ chính, nhưng danh sách id `LIGHT_CORE` giữ hai bài này ngoài vòng xoay và core fill của người trên novice, vẫn chọn được ở đổi bài cho novice và ai muốn nhẹ.

### 4.5 Test cuối cho E1 và E2

Test bằng `buildSession` thật, 12 tuần, focus bật và tắt, chạy riêng cho 14 bài cũ và toàn kho: plyo xuất hiện ở lower và legs ít nhất 2 buổi một tuần với 2 bài khác nhau; core ít nhất 4 buổi; abs từ 10 set ở 60 phút không focus; không buổi nào quá phút đặt; đổi bài vẫn thắng xoay. Phá thử (mutation) rồi xem test đỏ.

Focus chân ở 60 phút thắng phút theo thứ tự ở §4.4, nên lúc đó chỉ bắt buộc còn ít nhất một buổi có bài nhảy mỗi tuần.

### 4.6 Bài mới (E2)

Nguồn: `plyo-candidates.json` (21 hàng) và `core-candidates.json` (25 hàng), áp sửa của hai bản kiểm.

- Bỏ `ankle-hops` vì trùng `pogo-hops` (nới pogo-hops lên 8-15). Đổi video đầu của hurdle-hops sang id thứ hai.
- `kettlebell-swing` thành bài hinge có ngoài, không vào e1RM theo id.
- Core candidates chưa đủ trường: phải viết `cuesVi`, `cuesEn`, guide VI và EN từng dòng, `pattern`, `defaultRank`, `e1rmEligible`, `reviewed`. Đổi `range` thành `repRange`. Trường dùng là `coreType`, không phải `coreKind`.
- Không có ảnh thì khai `NEAR_PHOTOS` hoặc danh sách không ảnh theo `videos.test.ts`. Nhìn ảnh trước khi ghi "fit". Flat_Bench là close, Russian_Twist có đĩa tạ, Farmers_Walk là khung tải.
- Sửa `import-free-exercise-db.ts` bằng tay. KHÔNG chạy script đó.
- `joints.ts`, `EQUIPMENT_EN`, `handHeld`, en/content, guide.json, videos.json, images.ts, evidence.ts đều cập nhật.
- Sửa thẻ `plyo.block`, `plyo.skipped`: bản nháp trong `plyometrics.txt` mục 7, sửa theo verify (không hứa lợi ích gân, dây chằng, xương; không có "2 phút dây vẫn có lợi").

### 4.7 Đơn vị giây (E2)

- `measure: "seconds"` tùy chọn trên hàng catalog, lưu vào `set_logs.reps`. Dải cao nhất 60 giây, dưới trần 100 của DB, sync, `parseReps`, nên không cần migration CHECK. Nâng trần route assistant từ 50 lên 100. Comment `ponytail:` ghi rõ giữ trần 100 nghĩa là plank trên 100 giây không ghi được.
- Giữ được nâng dải: plank 20-60. `plank` là id `front-plank`.
- `targetRir` null, không calibration. Nhánh seconds là dòng đầu của `prescribe()`: thân người giữ tại đỉnh dải, không vượt đỉnh; carry tăng 2 kg rồi về đáy. Không vượt đỉnh là bắt buộc, nếu không dải trôi lên 63.
- Copy: `SetRow`, `plannedLine`, `doneText`, `recordLine`, `AssistantSheet`, `ai/assistant.ts`. Kỷ lục kind `seconds` với bước lớn. Loại bài giây khỏi volumeKg.
- Bản PWA cũ gặp id mới: `registerType: "prompt"` nên điện thoại giữ bản cũ tới khi bấm cập nhật. Client đọc `measure` phải ra TRƯỚC khi builder xếp bài giây. E1 đưa code đọc `measure` vào catalog-aware UI nếu rẻ; nếu không thì E2 kiểm tra bản cũ không crash và báo chủ app bấm Cập nhật.

### 4.8 Dụng cụ (E2)

Migration dữ liệu `0019` (`drizzle-kit generate --custom`): thêm `medicine_ball`, `jump_rope`, `ab_wheel` cho người đang có đủ 23 id. Không tick `mini_hurdle`, `decline_bench`. Test như `migrations.test.ts:65`. Đọc lại SQL: bảng `user_equipment` không có CHECK hay FK.

Lịch xoay bắt đầu bằng bài thân người, bài cần đồ xếp sau. Báo chủ app: phòng tập không có đồ thì bỏ tick hoặc đổi bài một chạm.

### 4.9 Trang Kho bài tập (E2)

Route mới `_app.bai-tap.tsx`, vào được từ tab Tuần hoặc thẻ buổi và từ Cài đặt. Lọc phía client trên `EXERCISES`: chip đúng hai chữ `Plyometrics`, `Core`, nhóm cơ, "hợp dụng cụ của tôi", ô tìm tìm được "plyo", "core", "bụng". Dùng lại `ExerciseCover`, `ExerciseImages`, `ExerciseVideo`, `guideFor`, `TabPage`, `Section`.

Chỉ xem, không thêm vào buổi tập. Đưa bài vào buổi là việc của đổi bài.

### 4.10 Plyo thân trên (E3)

Push và pull 1×3 trong phút dư, sau core fill, làm đầu buổi. Ul4 chỉ từ 75 phút. Không ghi lợi ích cụ thể trên thẻ vì liều dưới liều nghiên cứu.

Bốn việc bắt buộc trước khi xếp: lọc region ở Step 3 builder; kiểm region trong `rankSubstitutes` (không đổi box-jump sang chest pass); nhánh thân trên trong `jointsLoaded` (hôm nay đau vai không chặn plyo push-up, đau gối lại chặn: lỗi an toàn); bộ đếm tuần chỉ tính lower ở builder, `week.ts`, `assemble.ts`. `moderateOnly` áp cả thân trên. `plyo-push-up` là có pha bay, sửa `tierBasis`.

Lỗi `jointsLoaded` phải sửa ngay từ E2, vì bài plyo thân trên đã có trong catalog và đổi bài từ đó.

## 5. Món ăn

### 5.1 Xếp hạng (F1)

Một hàm xếp hạng duy nhất trong `packages/content/src/foods.ts`, dùng cho ô tìm, `guessFoods`, shortlist.

Thứ tự file: 221 món cũ giữ nguyên, món mới nối sau theo priority. Thêm `priority: "A"|"B"|"C"` vào schema (`store-priority.json`, cộng 16 món Đà Nẵng lên A, `banh-canh-ca-loc` ở B, `Bánh phở tươi` ở B).

Luật AND, theo thứ tự:
1. Dấu: câu gõ có dấu thì nhãn đúng dấu xếp trước; thưởng nhẹ cho nhãn đúng cả dấu kể cả từ không dấu ("canh" trước "cánh", "kho" trước "khô"). Chỉ đẩy xuống, không loại.
2. Khớp nguyên nhãn (tên hoặc alias) lên đầu ở mọi priority.
3. `nguyen-lieu` xuống dưới món nấu, trừ khi câu có sống, khô, tươi. Không miễn khi chỉ khớp sau bỏ dấu ("tôm kho" không ra Tôm khô).
4. C xuống dưới A và B.
5. Hạng: tên bắt đầu bằng cụm đã gõ trọn từ; mọi từ gõ là từ trọn trong tên; tên bắt đầu bằng tiền tố; tiền tố trong tên; alias khớp không nguyên.
6. A trước B. Rồi thứ tự file.

Khi AND rỗng và chữ gõ chỉ có một phần: rơi về chấm điểm (nguyên từ 1, đầu từ 0,8, đồng nghĩa 0,8, sai một ký tự 0,55, cùng dấu ×1,15, khác dấu ×0,6, idf, từ bổ nghĩa ×0,25, thưởng từ đầu), theo `ai-food-search.txt` và prototype của nó. Câu nhiều phần vẫn qua `guessFoods`. `guessFoods` và `Toneless` giữ AND nội bộ.

Sửa kèm: từ đơn vị đặt lại phải là từ đầu nhãn; thêm đơn vị `lát, củ, khúc, khoanh, bịch, thanh, múi, viên` vào `UNITS`, không thêm `bìa, nắm, cây`; sau "thêm" tìm món `them` trong toàn bộ kết quả; dấu tách mềm chỉ tách khi cả phần không khớp nhãn nào, và nhận "kèm" từ chữ có dấu; câu có chữ số thử khớp nguyên nhãn trước khi tách số lượng; `mỳ = mì`, `tíu = tiếu` trong `words()`; `nhỏ, lớn, to` là từ cỡ.

Bộ câu vàng chạy bằng vitest trên `foods.json` thật: 47 câu inventory, bộ giữ lại 25 câu và 32 câu cả bữa của `ai-food-search`, 85 cụm của `code-food`, và các ghim: top("cơm")=com-trang, top("bánh")=banh-mi-thit, top("trứng")=trung-chien, top("bún")=Bún tươi, bò kho, tôm kho, canh, ăn cơm, ăn ức gà, 50 g yến mạch, 1 chén yến mạch, cơm tấm lớn, trà đá kèm kem. Ở F1 chỉ có 221 món nên câu thuộc món mới bật ở F2.

### 5.2 Sửa yến mạch (F1)

Đổi tên `yen-mach` thành "Cháo yến mạch", xóa alias "cháo yến mạch", id giữ nguyên. F2 thêm "Yến mạch khô" không có alias trần. Ghim cả hai câu ở §5.1.

### 5.3 AI đọc câu và shortlist (F1)

- `SYSTEM` thành hằng cố định. Shortlist có số đưa vào user message: 12 dòng một món, 8 dòng mỗi phần, tối đa 40. Dùng chung hàm xếp hạng.
- Bỏ enum id và `maxItems`. Code kiểm `foodById`, cắt số dòng.
- Route `cc/` không ép schema, nên parser phải bắt buộc mọi trường mới. Thiếu thì bỏ dòng, không bỏ qua check.
- Unknown trùng nhãn thành pick, trừ khi đã pick (không để `mergePicks` cộng đôi). `STORE_NAMES` giữ toàn kho, so bằng NFC + lowercase khi tên có dấu, để "Bánh bơ" không bị coi là "Bánh bò".
- Hỏi Forge dùng chung đường này: `assistant.ts` phải qua test.

### 5.4 Hàng "Tìm bằng AI" (F1)

- Chữ nhìn thấy, đặt ngay trên "Tự nhập món…", bỏ icon micro. Nút "Đọc món" đổi theo, vẫn cùng hành vi cho câu nhiều món. Viết lại `food-log.test.tsx:410-422`.
- Hiện khi `aiEnabled`, online, từ 3 chữ cái, và chữ gõ không khớp đúng một nhãn. Chỉ gọi khi bấm.
- Mở rộng `/food/parse` bằng `mode` và `lang`, không thêm route. Mode dish không tick, không thay danh sách, thất bại không gọi `guessFoods`.
- Reply dish: `name, portion, quantity, nhom, parts[{n,g}], grams, kcal, proteinG, fatG, carbG, alcoholG`, số cho MỘT phần. Bắt buộc dòng dầu mỡ và đường trong prompt. Mặc định 1 ứng viên, tối đa 3 khi tên mơ hồ, tổng tối đa 4.
- Check: bỏ khi 4-4-9+7A lệch quá 25%, gắn cờ từ 15 đến 25%; bỏ khi quá `CUSTOM_MAX` tính SAU khi nhân quantity (`linesOf`, `guessOf`); parts lệch grams quá 15% thì bỏ. Gắn cờ khi kcal/g hoặc kcal so món neo ngoài ×0,4-2,5. Từ đầu "bánh", "sữa" không làm neo. Dòng gắn cờ vẫn hiện, không tick.
- Không có điểm tự tin do model chấm. Hiện nhãn "AI ước tính", thành phần, và câu "Số của AI tính theo phần quán bình thường, có thể lệch nhiều, nhất là dầu mỡ và cỡ phần. Biết rõ hơn thì sửa số." Không ghi ±35% hay "khớp thẻ". Khoảng hiển thị chỉ là số chọn. Sửa thẻ `food_estimates` nếu cần cho khớp.
- Thời gian: đường bấm hàng AI có budget server 20 giây, client 25 giây. `assistant` và "Đọc món" giữ `budgetMs` 12 giây và `PARSE_TIMEOUT_MS` 15 giây. Client luôn dài hơn server. `maxTokens` chỉ nâng cùng budget.
- Hạn mức: 30 lần gọi AI thật mỗi người mỗi ngày, trong bộ nhớ.
- Bẫy: `ticket` chỉ bỏ kết quả, request vẫn tốn quota; `syncOpSchema` cắt khóa lạ nên `portion` phải vào cả `engine/sync.ts` và `opOf`; id tự chế không vào `foodId`; portion tiếng Việt trên máy tiếng Anh.

### 5.5 Thử thật (sau deploy F1)

Tối đa 5 lần gọi thật, một agent, dùng gateway trong `forge-api-1`. Thử `model(low)` qua env trước (`AI_MODEL_FOOD_TEXT=cc/claude-opus-5-5(low)`), đọc `usageHistory` để lấy token và thời gian. Sim giữ AI tắt, test bằng gateway giả.

### 5.6 Món của bạn (F1)

Dẫn xuất từ `food_log_items` với `food_id` null: `GET /api/food/mine`, 365 ngày, tối đa 200, gộp theo tên. Trộn vào ô tìm trên máy với nhãn "Món của bạn", không gọi AI. Khớp đúng tên thì không hiện hàng AI. Khóa so sánh giữ dấu.

Comment `ponytail:` ghi: mất khi xóa dòng cuối, nâng cấp bằng bảng riêng nếu chủ app phàn nàn. Bảng `food_ai_estimates` dùng chung bị cắt: số đầu tiên thành vĩnh viễn và không có đường sửa (Phở 1150 kcal lọt check), mà app gần như một người dùng nên món đã ghi là đủ giữ số.

### 5.7 Duyệt nhóm (F1, đầy đủ ở F2)

- 17 nhóm theo bảng `dish-inventory.txt` mục 3, kèm chuyển 27 món cũ sang nhóm đúng. `region` giữ `da-nang`, không thêm bac/trung/nam.
- Ô trống hiện chip nhóm và số món trong kho. Bấm chip ra danh sách có "Xem thêm". Tìm hiện 12-15 dòng, có "Xem thêm". Món quen vẫn đứng trên.
- Nhãn nhóm nằm ngoài chunk `@forge/content/foods`, không kéo cả kho vào chunk Hôm nay. Có test chặn.

### 5.8 Dữ liệu (F2)

Lô A rồi lô B, tổng 1147 món, kho thành 1368. Lô C (995 món) không ra đợt này vì khó kiểm và AI đã phủ phần đuôi.

- Nối cuối file. Không thêm tên trùng khít các từ ngắn đang ghim (Cơm, Trứng, Phở, Bún bò, Bánh mì, Cơm tấm, Sữa chua, Bia, Ức gà, Gỏi cá).
- Agent tự viết số, tham chiếu dòng Viện Dinh dưỡng đã tải (`downloads/vf-vdd/`), USDA trong `food-source-values.json`, và món tương tự trong kho. Portal chỉ là mốc đối chiếu, không chép hàng loạt, không ghi là nguồn: không thấy licence mở, không có gram, nhiều dòng một mẫu theo quán.
- Script kiểm bắt buộc, món chưa qua thì không vào `foods.json`: Atwater 15% có sẵn (+7·alcohol); `M × 1,4 × 10 ≤ 20000`, tức M ≤ 1428; dải kcal/g theo nhóm lấy từ portal và kho; biến thể không vô lý (đặc biệt ≥ thường, cỡ lớn ≥ cỡ nhỏ); khớp nguyên tên portal mà lệch quá 25% thì xem lại; sizes mặc định 0,7/1,4 (đồ đóng gói và 100 g 0,5/1,5); nhãn duy nhất sau `normalizeVi`; `nameVi` ≤ 60; NFC; alias thật, không alias trần cho nguyên liệu sống; bia rượu có `alcoholG`.
- Mỗi món có id slug từ tên, serving có dòng EN (`sheets.ts`), đơn vị serving nằm trong `UNITS`. "1 trái" đang dịch "1 cob", sửa. Thêm alias "bánh lọc". Chạy biome format sau khi sinh JSON.
- Test đổi: `TARGETS`, cap `them` lên 30, 2 danh sách id chính xác; test đóng băng 221 id và số; fixture đổi sang tên chế (Bánh căn, Cơm cháy, pizza). Đọc code-food mục d.
- `food-parse` theo `do-uong` là ml: đồ uống đóng hộp nằm ở `do-uong`.
- Đo gzip thật của chunk sau khi gộp. Kỳ vọng khoảng 49 kB.

## 6. Ngoài phạm vi, nêu rõ với chủ app

- Số của 221 món cũ không đổi. Bốn biến thể mì Quảng, bún chả cá, bánh xèo, bánh bao lệch dòng Viện Dinh dưỡng; chưa kết luận ai đúng vì dòng đó không có gram. Làm riêng nếu chủ app muốn.
- Không gắn `verified:true` đợt này.
- Lô C để sau.

## 7. Hạn chế đã biết

- Toàn bộ số món mới là ước tính, chưa đo.
- Video candidates đã kiểm oEmbed, chưa ai xem nội dung.
- Không có nghiên cứu xoay bài. Không có nghiên cứu LLM trên món Việt. Số set và nhịp 4 tuần là phán đoán.
- Tên "bóng tạ", "đập bóng tạ" là cách gọi phòng tập theo phán đoán.
