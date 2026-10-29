# Forge — Phụ lục: ghi món, giao diện kiểu Apple Fitness, cân nặng và lời văn

- Ngày: 2026-10-29
- Trạng thái: quyết định cho vòng làm tiếp theo (nhánh `food-log`)
- Bổ sung cho: `2026-10-28-forge-design.md` (gọi tắt "spec"). Chỗ nào phụ lục này nói khác spec thì phụ lục thắng; chỗ nào không nhắc thì spec giữ nguyên.
- Quy ước như spec: **[Chủ dự án]** là điều chủ dự án đã quyết; **[Claude]** là lựa chọn của Claude, đổi được.

---

## 0. Lời chủ dự án và thứ tự thẩm quyền

**Chủ dự án, 2026-10-29, nguyên văn:**
1. "không có phần nhập đồ ăn vào để fill chỉ tiêu calo hôm nay à?, giao diện thế này thì vẫn chưa apple chưa hiện đại lắm nhé". Sau đó chủ dự án chọn ghi món kiểu **"Gõ món + món quen"** và giao diện kiểu **"Apple Fitness / Sức khỏe"**.
2. "cân hôm nay và cân xu hướng là cái đéo gì nhỉ? tiếng việt vẫn chưa ra hồn, nhập cân nặng hiện tại 56 thì nó ra 68,6 là sao".
3. "trang menu vẫn quá nhàm chán". Chủ dự án nói về màn Hôm nay trước, rồi tới mọi màn khác.

Thứ tự thẩm quyền vẫn như spec §22: câu nguyên văn của chủ dự án > brief > spec > nghiên cứu. Vì vậy câu 1 thay các chỗ sau trong spec:
- §4 G3 "Không ghi món trong v1".
- §6 mục 12 "ghi món để sau".
- §7.5 và §8.4 "Để sau, không làm trong v1".
- §21 "Không ghi món".
- §11 và §19 "tông sáng, font Be Vietnam Pro".

Câu 2 thay §8.1 "Xu hướng cân… chỉ dùng để hiển thị". Cụ thể xem §D.

**Không làm lần này** [Chủ dự án]: ghi món bằng ảnh, mã vạch, chụp nhãn, lên thực đơn.

**Cũng chưa làm** [Claude]:
- AI ghép món từ nguyên liệu L0.
- "Lưu thành món của tôi" (L3). Món quen đã lo việc gọi lại món tự nhập.
- Điều chỉnh dầu mỡ, nước chấm, mâm cơm, % đường và topping.
- Nhóm chỉ số 2 (chất xơ, natri, đường, cồn).
- Bộ đánh giá tách món chạy với model thật.

---

## A. Ghi món (bản tối thiểu)

### A.1 Kho món: dữ liệu nội dung, không phải bảng [Claude]

Đề bài gợi ý một bảng `foods`. Phụ lục chọn khác: kho món là dữ liệu có version trong `packages/content`, giống `exercises.json` và thẻ bằng chứng (spec §12, quyết định Phần 1). Lý do:
- Nhật ký đã chụp lại dinh dưỡng lúc ghi, nên không cần khóa ngoại.
- Web đóng gói sẵn kho món, nên tìm món chạy ngay trên máy, kể cả khi mất mạng hay Mac ngủ.
- Không cần script seed hay migration cho dữ liệu.
- API vẫn kiểm `foodId` với đúng kho này ở biên tin cậy.

**File.** `packages/content/src/foods.json`, kèm `foods.ts`. File `foods.ts` kiểm schema bằng zod và export `foods`, `foodById` và `searchFoods`. Web nạp `foods` bằng `import()` khi mở sheet Ghi bữa, để màn Hôm nay không nặng thêm.

**Một món:**

```jsonc
{
  "id": "mi-quang-ga",            // kebab-case, never renamed or reused (logs keep their snapshot)
  "nameVi": "Mì Quảng gà",
  "aliases": ["mỳ quảng gà"],     // real synonyms only; no-diacritic forms are derived, not typed
  "category": "bun-pho-mi",       // bun-pho-mi | com | banh-xoi-chao | do-uong | che-an-vat | gym | them
  "region": "da-nang",            // optional
  "serving": "1 tô",              // natural unit: tô / đĩa / chén / ly / cái / hộp / phần / quả
  "grams": 450,                   // grams (ml for drinks) of size M
  "kcal": 560, "proteinG": 28, "fatG": 18, "carbG": 70,   // for size M, quantity 1
  "sizes": { "S": 0.7, "M": 1, "L": 1.4 },
  "source": "Ước tính (Claude), chưa kiểm chứng",
  "verified": false
}
```

**Quy tắc trung thực** (thắt chặt quy tắc seed của spec §8.4):
- Mọi con số là ước tính. Không bao giờ bịa trích dẫn.
- Món không có nguồn ghi chép thì `source` đúng bằng chuỗi `"Ước tính (Claude), chưa kiểm chứng"` và `verified: false`.
- `verified: true` chỉ khi người xây đã thật sự mở một nguồn mở có ghi gram (USDA FDC, công thức có gram…) và ghi URL vào `source`.
- Không đưa số liệu của Viện Dinh dưỡng vào repo (giấy phép, spec §5 và §8.4).

**Seed khoảng 200 món**, theo nhóm của spec §8.4:

| Nhóm | Số món |
|---|---|
| Bún, phở, mì | 60 |
| Cơm | 40 |
| Bánh, xôi, cháo | 25 |
| Đồ uống | 25 |
| Chè, ăn vặt | 20 |
| Đồ ăn người tập gym (ức gà, whey, trứng, yến mạch, sữa chua…) | 30 |
| Món thêm (`them`): trứng, quẩy, chả, thêm cơm, thêm thịt… | ≤ 15, ngoài 200 |

- **Món Đà Nẵng làm trước** (`region: "da-nang"`, ít nhất 15 món): mì Quảng (gà, tôm thịt, cá lóc, ếch), bún chả cá, bánh xèo, bánh canh cá lóc, bún mắm nêm, bánh tráng cuốn thịt heo, bê thui, bánh bèo, bánh nậm, bánh bột lọc, nem lụi, cao lầu, bún bò Huế, gỏi cá Nam Ô.
- **Đồ uống:** cà phê sữa đá, cà phê đen đá, bạc xỉu, trà đá, nước mía, sinh tố bơ, nước cam, bia lon, nước ngọt lon. Trà sữa trân châu tách theo cỡ: S ≈ 350 ml, M ≈ 500 ml, L ≈ 700 ml. Riêng trà sữa có hai món: đường bình thường, và ít đường không topping.

**Test nội dung** (`packages/content/test/foods.test.ts`):
- `id` không trùng.
- `nameVi` sau chuẩn hóa không trùng.
- Số món mỗi nhóm nằm trong khoảng ±20% số mục tiêu.
- Có ít nhất 15 món `da-nang`.
- `S < M = 1 < L`.
- `|4·đạm + 4·tinh bột + 9·béo − kcal| ≤ 15% kcal`.
- Món `verified: false` có `source` đúng chuỗi ước tính; món `verified: true` có `source` chứa `http`.

### A.2 Tìm món không dấu

- `normalizeVi(s)` nằm trong `packages/engine/src/food.ts`. Hàm này làm bốn việc: chuyển chữ thường, NFD, bỏ dấu kết hợp, và **đổi `đ`/`Đ` thành `d` riêng** (NFD không tách chữ `đ`). Sau đó gộp khoảng trắng.
- Chỉ mục được dựng một lần, gồm tên, các alias và dạng không dấu của chúng.
- `searchFoods(q, limit = 8)` làm theo các bước sau:
  1. Bỏ số lượng ở đầu câu ("2", "1,5", "nửa" → 0,5) và từ chỉ đơn vị (tô, đĩa, chén, ly, cái, hộp, phần, suất).
  2. Mọi từ còn lại phải khớp phần đầu của một từ trong tên hoặc alias.
  3. Xếp hạng: trùng tên > tên bắt đầu bằng câu tìm > khớp đủ từ ở tên > khớp ở alias.
- Có test cho các ca: "pho bo" ra "Phở bò", "mi quang" ra "Mì Quảng…", "dau phu" ra món có "đậu phụ", "2 trung" ra trứng với số lượng 2.

### A.3 Dữ liệu ghi món

Bảng mới `food_log_items`, đặt trong `packages/db/src/schema/nutrition.ts`. Migration tạo bằng `drizzle-kit generate`, chạy bằng `migrate-cli.ts`.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | máy khách sinh ra, nên gửi lại không tạo dòng thứ hai |
| `user_id` | như các bảng khác | |
| `day` | date | ngày địa phương (+07), giống `weigh_ins` |
| `logged_at` | timestamptz | |
| `food_id` | text, null được | null là món tự nhập |
| `name` | text | tên hiển thị, chụp lúc ghi |
| `size` | text, null được | check `in ('S','M','L')`; null khi tự nhập |
| `quantity` | numeric(3,1) | check 0,5–10 |
| `kcal` | integer | check 0–20000 (lớn nhất có thể: món 1.400 kcal × L 1,4 × 10) |
| `protein_g` | numeric(5,1) | |
| `fat_g` | numeric(5,1), null được | |
| `carb_g` | numeric(5,1), null được | |
| `estimate` | boolean | true khi lấy từ kho với `verified=false` |
| `deleted_at` | timestamptz, null được | |
| `created_at` | timestamptz | |

Thêm chỉ mục `(user_id, day)`.

- **Xóa mềm là bắt buộc.** Nếu xóa cứng, một `food.log` được gửi lại sẽ chèn lại món đã xóa.
- **Không có bảng `food_logs` (bữa).** Nhãn bữa sáng, trưa, chiều, tối do giao diện suy ra từ giờ của `logged_at`: trước 10:30, trước 14:30, trước 17:30, còn lại.
- **Dinh dưỡng một dòng** = số của món × hệ số cỡ × số lượng. Hàm `nutrientsFor(food, size, qty)` trong engine làm tròn kcal về số nguyên và gram về 1 chữ số. Web và API dùng chung hàm này.

### A.4 Ghi qua outbox (chạy được khi mất mạng) [Claude]

Món được ghi qua outbox giống `sport.log`, vì ở quán sóng yếu hay Mac ngủ vẫn phải ghi được. Thêm hai op vào `packages/engine/src/sync.ts`:
- `food.log`: `{ op, id, loggedAt, day, foodId | null, name, size | null, quantity, kcal, proteinG, fatG?, carbG? }`.
- `food.delete`: `{ op, id, at }`.

Ở biên tin cậy, `routes/sync.ts` kiểm như sau:
- `day` phải bằng `localDate(loggedAt)`, **không** lấy theo `now()` của server, vì op gửi bù sau một đêm Mac ngủ vẫn phải rơi đúng ngày.
- `loggedAt` nằm trong [now − 7 ngày, now + 5 phút]. Sai thì trả `invalid`.
- Có `foodId`:
  - id phải có trong kho, nếu không thì `invalid`.
  - `size` thuộc S/M/L, `quantity` 0,5–10 theo bước 0,5.
  - Server **tính lại** tên và dinh dưỡng từ kho và bỏ qua số máy khách gửi.
- Tự nhập: tên dài 1–60 ký tự sau khi cắt khoảng trắng, kcal là số nguyên 0–3000, đạm 0–300, `size` là null.
- Các giới hạn trên được kiểm trước khi chèn và trả `invalid` rõ ràng, để không op nào chạm check của bảng.
- Chèn bằng `onConflictDoNothing(id)`, nên gửi lại thì trả `duplicate`.
- `food.delete` đặt `deleted_at` nếu dòng đó còn sống:
  - Dòng đã xóa: `duplicate`.
  - Dòng của người khác: `forbidden`.
  - Không thấy dòng: `invalid`. Outbox giữ thứ tự gửi, nên log luôn đi trước delete.

**Hoàn tác:**
- Hoàn tác một lần thêm thì gửi `food.delete`.
- Hoàn tác một lần xóa thì gửi `food.log` chép lại món đó với id mới. Không cần op "restore".

**Món đang chờ gửi được đọc thẳng từ bảng `outbox` của Dexie** (lọc các op `food.*`). Vì vậy không thêm bảng Dexie, không tăng version, và phạm vi transaction của `enqueue` giữ nguyên. Op bị đưa vào dead letter thì không hiện nữa.

### A.5 API

Mọi route dùng `requireUser` và `requireNotBlocked`.

| Route | Việc |
|---|---|
| `GET /api/food/today` | `{ day, items[], totals: { kcal, proteinG, fatG, carbG, approx } }`. Chỉ lấy dòng chưa xóa của ngày địa phương hôm nay. `approx` = có ít nhất một dòng `estimate`. |
| `GET /api/food/recent` | Món quen: tối đa 8 nhóm trong 30 ngày, gom theo (`food_id`, `size`, `quantity`). Món tự nhập gom theo (tên, kcal, đạm). Xếp theo số lần ghi, hòa thì món ghi gần hơn đứng trước. |
| `POST /api/food/parse` | `{ text }` dài 1–200 ký tự. Trả `{ source: "ai" \| "search", items: [{ foodId, size, quantity }] }`. |

**Không có route tìm món:** việc tìm chạy trên máy (A.2). Các lần ghi và xóa đi qua `POST /api/sync` (A.4).

**`/food/parse` dùng một danh sách đóng** (spec §9):
- **Prompt.** Gọi `gateway.chat("food_text", …)` với system prompt tiếng Việt, kèm danh sách `id | tên | khẩu phần` của cả kho (khoảng 200 dòng). Chỉ gửi đúng câu người dùng gõ, không gửi dữ liệu nào khác.
- **JSON schema đóng:** `items` tối đa 8 phần tử. Mỗi phần tử có `foodId` là `enum` gồm mọi id trong kho, `size` là `enum` S/M/L, `quantity` là số.
- **Kiểm lại mọi thứ ở server:**
  - id phải có trong kho.
  - `size` phải hợp lệ.
  - `quantity` được làm tròn về bước 0,5 rồi phải nằm trong 0,5–10.
  - Cùng id và cùng cỡ thì cộng dồn số lượng.
- **Trả sai thì cho AI sửa**, tối đa 2 vòng sửa (spec §9).
- **Ngân sách thời gian:** tổng 12 giây cho cả lượt. Thêm tùy chọn `timeoutMs` cho từng lần gọi `chat`; mặc định 60 giây của gateway là cho nhận xét tuần.
- **Khi nào trả `source: "search"`:** AI lỗi hay hết giờ, trả rỗng, vẫn sai sau 2 vòng sửa, hoặc `users.ai_enabled = false`. Khi đó `items` là kết quả của `searchFoods` cho từng đoạn câu, tách theo ",", "+", " và ", " thêm ". Mỗi đoạn lấy kết quả đầu, cỡ M, số lượng đọc từ đầu đoạn. Không bao giờ là ngõ cụt.
- **Test** dùng gateway giả, gồm các ca: id lạ bị bỏ, cỡ sai bị bỏ, số lượng 0 hoặc 99 bị kẹp hay bỏ, JSON hỏng thì sửa rồi rơi về tìm, AI hết giờ thì ra `search`, `ai_enabled=false` thì không gọi AI.

### A.6 Giao diện ghi món

**Chỗ mở sheet:**
- Nút "Ghi bữa ăn" ngay dưới vòng tròn tổng quan ở Hôm nay (B.4).
- Ô "Ghi bữa" đầu tiên trong Lối tắt.
- Chạm vào thẻ "Bữa hôm nay".

**Sheet "Ghi bữa ăn"** (`FoodLogSheet`, dựng trên `ModalSheet`):
1. **Món quen** nằm trên cùng: các chip có thể cuộn ngang, ví dụ "Phở bò · M", "Cà phê sữa đá". Chạm một chip là thêm ngay và hiện thông báo "Đã thêm Phở bò, khoảng 450 kcal. **Hoàn tác**". Vậy là hai chạm từ Hôm nay. Chưa có món quen thì ẩn hàng này.
2. **Ô gõ**, gợi ý "Ví dụ: 1 tô phở bò thêm trứng". Mỗi lần gõ thì hiện ngay kết quả tìm trên máy. Bấm "Đọc món" (hoặc Enter) khi có mạng và AI đang bật thì gọi `/food/parse`. Trong lúc chờ, dòng "Đang đọc món…" hiện cạnh kết quả tìm. Kết quả AI tới thì thay danh sách, và các món AI chọn được đánh dấu sẵn.
3. **Mỗi món ứng viên** có:
   - Tên.
   - Khẩu phần, ví dụ "1 tô · khoảng 450 g".
   - Ba chip **S / M / L**: một nút chọn có nhãn chữ, mặc định là cỡ AI chọn, không thì M.
   - Nút bước số lượng "− 1 +" (bước 0,5).
   - Số tính ngay, ví dụ "≈ 560 kcal · 28 g đạm".
   - Ô chọn.
   - Mọi chỗ chạm cao ít nhất 44 px.
4. **Nút cuối sheet:** "Thêm 2 món · ≈ 780 kcal". Bấm xong thì đóng sheet và hiện thông báo kèm Hoàn tác.
5. **Dòng cuối danh sách:** "Không thấy món? **Tự nhập**". Bấm vào thì mở form ba ô: "Tên món", "Calo (kcal)" (bắt buộc), "Đạm (g)" (không bắt buộc, mặc định 0). Số tự nhập hiện đúng như người dùng gõ, không có dấu ≈.
6. **Dòng chú thích nhỏ:** "Số calo của món là ước tính. Món chưa kiểm chứng có thể lệch khoảng ±35%, món đã kiểm chứng khoảng ±20%."

**Mất mạng:** tìm món, Món quen (bản lưu gần nhất) và Tự nhập vẫn chạy. Nút "Đọc món" bị tắt và có dòng "Cần mạng để AI đọc câu". Món mới vào outbox và cộng ngay vào vòng tròn.

**Hiện đã ăn so với chỉ tiêu:**
- Vòng calo và vòng đạm (B.4) kèm số lớn "1.240" và dòng nhỏ "/ 2.100 kcal". Bên dưới là dòng "Còn 860 kcal" và "Còn 38 g đạm".
- Có món ước tính trong ngày thì số tổng có dấu "≈".
- Đủ chỉ tiêu thì ghi "Đủ chỉ tiêu hôm nay". Vòng chạy tiếp sang vòng thứ hai, **cùng màu, không đổi sang đỏ, không có chữ "vượt"** (spec §8.7).
- Bệnh thận (đạm tối đa): nhãn ghi "Đạm (tối đa)" và dòng dưới ghi "Còn tối đa 15 g". Không có lời giục ăn thêm đạm.

**Thẻ "Bữa hôm nay":**
- Danh sách gom theo bữa. Mỗi dòng có tên, cỡ × số lượng, "≈ kcal" và đạm.
- Chạm một dòng thì mở sheet nhỏ có nút "Xóa khỏi hôm nay". Xóa xong hiện "Đã xóa Phở bò. **Hoàn tác**".
- Chưa có món nào: "Chưa ghi món nào hôm nay." kèm nút "Ghi bữa ăn".

**Ẩn số** áp cho mọi số của ghi món:
- Vòng tròn chỉ còn đường nền, giống thanh macro hiện nay.
- Số thay bằng `shown()`.
- Tên món vẫn hiện.

**Giữ nguyên lần này:** check-in tuần, câu tự báo "Tuần qua bạn ăn so với chỉ tiêu thế nào?" và toàn bộ bộ quy tắc năng lượng. Nhật ký món **không** đi vào mức duy trì, check-in hay nhận xét tuần. Không có TDEE tính theo lượng ăn.

### A.7 Ghi chú khi làm phía sau [Claude]

- **Kho món:** 208 món và 13 món thêm, trong đó 23 món Đà Nẵng. Mọi món đều `verified: false` với chuỗi ước tính. Bia có thêm `alcoholG` (cồn 7 kcal/g) vì năng lượng của bia chủ yếu đến từ cồn; test năng lượng cộng cả phần này.
- **Nạp kho:** web nạp bằng `import("@forge/content/foods")`. Kho không nằm trong `@forge/content` gốc, nên màn Hôm nay không phải tải nó.
- **Tìm món:** `searchFoods(q, limit = 8)` trả `{ quantity, foods }`. Món cùng hạng giữ thứ tự trong kho (món hay ăn đặt trước). Từ chỉ đơn vị chỉ bị bỏ khi đứng ngay sau số lượng, vì "cái" và "cải" chuẩn hóa giống nhau. `guessFoods(text)` là kết quả `source: "search"` của `/food/parse`.
- **Kiểu dùng chung** nằm trong `@forge/engine`: `FoodLogItem`, `FoodToday`, `RecentFood`, `FoodRecent`, `FoodPick`, `FoodParse`, cùng `nutrientsFor`, `foodTotals`, `toQuantity` và `mergePicks`.
- **Món tự nhập:** kcal và đạm là tổng của cả dòng, đúng như người dùng gõ, không nhân với `quantity`.
- **Món quen:** `/food/recent` trả `{ items: RecentFood[] }`. Món trong kho lấy số hiện tại của kho, món tự nhập lấy dòng mới nhất của nhóm. Mỗi chip đủ để tạo một `food.log` mới, chỉ cần thêm `id`, `loggedAt` và `day`.
- **Đọc món bằng AI:**
  - JSON hỏng hoặc sai dạng thì cho AI sửa, tối đa 2 lần.
  - Món có id lạ, cỡ sai hoặc số lượng dưới 0,5 thì bị bỏ. Số lượng trên 10 bị kẹp về 10.
  - Bỏ hết mà không còn món nào thì cũng cho AI sửa.
  - AI trả danh sách rỗng thì dùng kết quả tìm ngay, không hỏi lại.

---

## B. Giao diện kiểu Apple Fitness / Sức khỏe

### B.1 Sáng, tối và màu

App theo cài đặt sáng hay tối của iPhone:
- `index.html` có một script inline nhỏ chạy trước lần vẽ đầu tiên. Script này đặt class `dark` lên `<html>` theo `matchMedia('(prefers-color-scheme: dark)')` và nghe khi cài đặt đổi. Konsta 5 bật chế độ tối theo class `.dark`.
- Thêm `color-scheme: light dark` vào CSS.
- Có hai thẻ `<meta name="theme-color" media=…>`: `#F2F2F7` cho sáng và `#000000` cho tối. `background_color` trong manifest đổi thành `#F2F2F7`.
- Mọi màu viết cứng hiện nay trong `apps/web/src` (`#xxxxxx`, `bg-white`, `bg-black/[…]`; khoảng 60 chỗ trong 14 file) được thay bằng token.

**Token** (đặt trong `@theme` và `.dark` của `styles.css`):

| Token | Sáng | Tối | Dùng cho |
|---|---|---|---|
| `bg` | #F2F2F7 | #000000 | nền trang |
| `card` | #FFFFFF | #1C1C1E | thẻ, danh sách, sheet |
| `card-2` | #F2F2F7 | #2C2C2E | ô nhập trong thẻ, đường nền của chip |
| `text` | #1C1C1E | #F5F5F7 | chữ chính |
| `text-2` | #6C6C70 | #A1A1A6 | chữ phụ (5,2:1 / 6,6:1 trên `card`) |
| `separator` | rgb(60 60 67 / .18) | rgb(84 84 88 / .6) | đường kẻ |
| `ink` (link) | #C2410C | #FF7A3D | chữ link và nút viền (5,2:1 / 6,6:1). Không dùng làm nền nút |
| `brand-primary` (nút tô màu) | #C2410C | #C2410C | nền nút chính, chữ trắng (5,2:1) ở cả hai chế độ; Konsta đọc màu này |
| `kcal` | #E8590C | #FF7A3D | vòng calo, icon, số lớn |
| `protein` | #248A3D | #30D158 | vòng đạm |
| `workout` | #0071E3 | #3D9BFF | vòng buổi tập, cột tuần, màn tập |
| `weight` | #0E7C86 | #3CC8D6 | cân nặng, đường biểu đồ |
| `streak` | #B45309 | #FFB340 | chuỗi tuần, ngọn lửa |
| `*-deep` | workout #0050A8 · protein #1B6B30 · kcal #B03A06 · weight #0B5F67 · streak #8A4006 | như cột sáng | nền gradient có chữ trắng (≥ 6:1) |

**Màu chỉ số** (`kcal`, `protein`, `workout`, `weight`, `streak`) chỉ dùng cho vòng tròn, icon, phần tô và số lớn từ 24 px đậm trở lên. Chữ nhỏ luôn dùng `text` hoặc `text-2`, vì màu xanh lá sáng chỉ đạt 4,4:1. Đường nền của vòng tròn là chính màu đó ở 18% (sáng) hoặc 28% (tối). Không dùng tím hay indigo (spec §11). `--color-brand-primary` của Konsta giữ #C2410C ở cả hai chế độ, vì Konsta tô nút bằng màu này với chữ trắng. Link và nút viền dùng class `text-ink` riêng.

### B.2 Chữ

**Font hệ thống thay Be Vietnam Pro** (thay §11 và §19):
- Chữ: `-apple-system, system-ui, "Segoe UI", Roboto, sans-serif`. Trên iPhone đó là SF Pro, hiện dấu tiếng Việt tốt và có đủ độ đậm.
- Số: `ui-rounded, -apple-system, system-ui, sans-serif` cùng `font-variant-numeric: tabular-nums`. Trên Safari, `ui-rounded` là SF Pro Rounded.
- Bỏ `@fontsource/be-vietnam-pro` (gỡ cả import lẫn dependency).

| Bậc | Cỡ / dòng | Độ đậm |
|---|---|---|
| Tiêu đề lớn của màn | 34/41 | 700 |
| Số tổng quan (vòng tròn) | 44/48 rounded | 700 |
| Số chỉ số trong ô | 28/32 rounded | 700 |
| Tiêu đề thẻ lớn (hero) | 22/28 | 700 |
| Tiêu đề thẻ, tiêu đề nhóm | 20/25 | 700 |
| Chữ thường | 17/22 | 400 |
| Phụ | 15/20 | 400 |
| Chú thích, nhãn trục | 13/18 | 400–600, màu `text-2` |

Đơn vị đứng sau số lớn có cỡ 15–17, đậm 600, màu `text-2`, ví dụ "1.240 kcal".

### B.3 Thẻ, danh sách, biểu đồ, thanh điều hướng, chuyển động

- **Thẻ:**
  - Nền `card`, bo 20 px, đệm 16 px, không viền, không bóng.
  - Cách nhau 12 px, lề trang 16 px.
  - Mỗi nhóm có tiêu đề 20/25 đậm, như "Nổi bật" của app Sức khỏe.
  - Có ba kiểu để không lặp một khối trắng: **hero** (gradient màu `*-deep` từ trên trái xuống dưới phải, chữ trắng), **ô chỉ số** (nửa chiều ngang, icon tròn màu ở góc, số lớn, biểu đồ nhỏ ở đáy), và **thẻ danh sách**.
- **Danh sách:** danh sách inset của Konsta trên nền `card`, mỗi dòng cao ít nhất 44 px, có chevron. Ở Cài đặt, mỗi dòng có icon trắng trên ô vuông bo 7 px kích thước 29 px, nền là màu chỉ số, giống app Cài đặt của iOS.
- **Biểu đồ** vẽ bằng SVG inline, không thêm thư viện (spec §11):
  - **Vòng tròn:** nét 14 px (12 px ở vòng nhỏ), đầu bo tròn, các vòng cách nhau 3 px, dùng `pathLength=100`. Ở 0 thì không vẽ chấm. Quá 100% thì vẽ tiếp vòng thứ hai cùng màu, có một chấm đầu đậm hơn.
  - **Cột:** 7 cột, từ T2 đến CN, đầu bo tròn. Ngày trống là chấm 4 px màu đường nền. Cột hôm nay đậm hơn. Nhãn trục 13 px `text-2`.
  - **Đường nhỏ:** nét 2 px, vùng dưới tô gradient từ màu 20% xuống 0. Điểm cuối có chấm 6 px kèm quầng. Không có trục.
  - Mọi biểu đồ có `role="img"` và `aria-label` nói số liệu, hoặc có bảng hay chữ đi kèm. Không có thông tin nào chỉ nói bằng màu.
- **Thanh tab:** giữ `Glass` của Konsta. Ở chế độ tối, nền là `rgb(30 30 30 / .6)` với `backdrop-filter: blur(20px) saturate(180%)`. Tab đang chọn vẫn có viên nền và nhãn đậm.
- **Navbar có "Quay lại":** giữ nền đặc, theo màu `bg` (đây là sửa lỗi de5c733: chữ cuộn không được hiện dưới "Quay lại"). Chỉ thanh tab là kính mờ.
- **Chuyển động:**
  - Vòng tròn tự chạy đầy lúc mở: `stroke-dashoffset`, 800 ms, `cubic-bezier(.2,.8,.2,1)`, dùng `@starting-style`. Nhờ vậy chỉ chạy ở lần vẽ đầu; tải lại dữ liệu chỉ trượt nhẹ tới số mới.
  - Thẻ hiện dần: opacity và `translateY(8px)`, 300 ms, mỗi thẻ trễ hơn thẻ trước 40 ms, tối đa 6 thẻ.
  - Tất cả nằm sau `motion-safe:`. Khi bật `prefers-reduced-motion: reduce` thì không có chuyển động.
  - Chỉ animate `transform`, `opacity` và `stroke-dashoffset`.

### B.4 Từng màn

**Hôm nay**, từ trên xuống:
1. **Tiêu đề:** ngày và lời chào như hiện nay.
2. **Thẻ tổng quan:**
   - Ba vòng đồng tâm, đường kính 152 px. Ngoài cùng là calo (`kcal`), giữa là đạm (`protein`), trong cùng là buổi tập tuần này (`workout`, số buổi xong / mục tiêu tuần, lấy từ `/api/stats`).
   - Bên phải là ba dòng, mỗi dòng có chấm màu, nhãn chữ, số lớn và dòng "còn lại".
   - Dưới cùng là nút "Ghi bữa ăn".
   - Chạm vào vòng tròn thì mở thẻ chi tiết chỉ tiêu.
3. **Hero "Buổi tiếp theo":**
   - Gradient `*-deep` theo mẫu buổi: Thân trên và Kéo dùng `workout`, Thân dưới và Chân dùng `protein`, Đẩy dùng `kcal`, buổi ngắn 25 phút dùng `streak`.
   - Có tên buổi, "6 bài · khoảng 60 phút", ảnh tư thế đầu (`imagesFor`) của tối đa 3 bài đầu, và nút trắng "Bắt đầu".
   - Ảnh là ảnh nền trắng, đặt trong ô trắng bo 12 px, giữ `object-contain`. Bài không có ảnh thì bỏ qua. Không bài nào có ảnh thì hiện icon tạ 64 px.
4. **Lưới ô 2 × 2:**
   - "Cân nặng": số lần cân gần nhất, đường nhỏ 30 ngày.
   - "Tuần này": cột phút tập theo ngày.
   - "Chuỗi tuần": ngọn lửa, "3 tuần liền".
   - "Bữa hôm nay": số món và món gần nhất. Chạm vào thì cuộn tới danh sách bữa.
5. **"Bữa hôm nay"**, xem A.6.
6. **Thẻ "Nếu… thì…"** và dòng "không bỏ 2 lần liền", như hiện nay nhưng theo kiểu mới.
7. **"Chi tiết chỉ tiêu":** thanh macro, chất xơ, các dòng trạng thái và cảnh báo, chỉ tiêu mới từ thứ Hai, và "Vì sao chỉ tiêu này?". Nội dung cũ của `TargetCard` trừ phần cân nặng.
8. **"Lối tắt":** các ô có icon tròn màu: Ghi bữa, Nhập cân nặng, Ghi môn thể thao, Đo vòng eo, Nếu… thì…, Đồng hồ nghỉ.

**Dữ liệu mới cho Hôm nay:**
- `/api/targets/today` thêm `lastWeighIn` (xem §D) và `recentWeighIns` (các lần cân được tính trong 30 ngày, cho đường nhỏ).
- `/api/stats` thêm `days: [{ day, minutes }]` cho 7 ngày từ T2 đến CN. Số phút gồm buổi tập đã xong và các môn thể thao.

**Khi mất mạng:**
- Kết quả gần nhất của `targets/today`, `stats`, `food/today` và `food/recent` được lưu trong `localStorage` theo người dùng và theo ngày, đặt trong `try/catch`.
- Hôm nay đọc bản lưu khi đúng ngày. Nếu không có bản lưu, vòng nào thiếu số thì vẽ đường nền kèm "—" và dòng "Chỉ tiêu sẽ hiện khi có mạng". Thẻ không biến mất như `TargetCard` hiện nay.

**Các màn khác:**

| Màn | Thay đổi |
|---|---|
| **Tuần** | Trên cùng là dải 7 ngày (T2–CN), mỗi ngày một vòng nhỏ (đầy khi có tập, giống tuần của app Fitness). Mỗi buổi kế hoạch là một thẻ có dải màu theo mẫu buổi, icon và ảnh nhỏ của bài đầu. Khối check-in tuần là một thẻ nổi bật có icon. |
| **Tiến độ** | Mỗi nhóm là một thẻ nổi bật, có icon màu, số lớn và biểu đồ. Cân nặng dùng đường màu `weight`, sức mạnh mỗi bài dùng đường màu `workout`. Chỉ số cơ thể (BMI, eo/chiều cao) là các ô có thanh đo kèm chữ mức. |
| **Thư viện** | Lưới chủ đề 2 cột, mỗi chủ đề có icon tròn và màu riêng: Tập luyện `workout`, Dinh dưỡng `kcal`, Thói quen `streak`, Kỹ thuật `protein`, Cân nặng và cơ thể `weight`. Chạm vào thì ra danh sách thẻ có chevron. |
| **Cài đặt** | Kiểu app Cài đặt của iOS: nhóm danh sách inset, mỗi dòng có ô icon màu. Giữ thanh Lưu dính dưới đáy. |
| **Các sheet** | Nền `card`, có thanh kéo, tiêu đề 22 đậm, ô nhập trên `card-2`, nút chính tô màu `ink`. |
| **Màn tập** | Giữ nguyên luồng, chỉ đổi màu và chữ sang token mới. Đồng hồ nghỉ dùng màu `workout`. Nút dừng khẩn cấp không đổi. |
| **Onboarding** | Chỉ đổi màu và chữ sang token mới. |

### B.5 Tiếp cận và hiệu năng

- Chữ đạt AA ở cả hai chế độ, kể cả chữ trên gradient. Thành phần đồ họa đạt ít nhất 3:1.
- Mọi chỗ chạm từ 44 px.
- Màu luôn đi kèm nhãn chữ hoặc icon.
- Vòng tròn có `role="progressbar"`, kèm `aria-valuenow` và `aria-valuemax` (như `WeekRing` hiện nay).
- Không thêm dependency nặng.
- `foods.json` chỉ tải khi mở sheet.
- Ảnh dùng `loading="lazy"`.
- Không có animation chạy liên tục.

---

## D. Cân nặng, lần cân "đã xác nhận" và lời văn

### D.1 Hiện số vừa cân trước

Ở thẻ/ô "Cân nặng" trên Hôm nay:
- **Số lớn:** lần cân gần nhất, ví dụ "56 kg". Nhãn trên số là **"Hôm nay"** khi lần cân là hôm nay, hoặc **"Lần cân gần nhất · 27/10"** khi là ngày khác.
- **Lần cân hôm nay chưa được tính** (lệch nhiều, chưa xác nhận): số vẫn hiện, kèm dòng "Chưa tính vào trung bình. Chạm để xác nhận."
- **Dòng phụ:** "**Cân nặng trung bình:** 68,6 kg · đang giảm 0,3 kg mỗi tuần". Kèm một dòng giải thích: "Trung bình của nhiều ngày, nên nó đi chậm hơn số trên cân và không nhảy theo nước hay bữa ăn."
- **Nút:**
  - Chưa cân hôm nay: **"Nhập cân nặng hôm nay"**.
  - Đã cân: **"Sửa cân nặng hôm nay"**.
  - Sheet dùng cùng tên làm tiêu đề.
- **Cài đặt:** "Số lúc bắt đầu" đổi thành **"Cân nặng lúc bắt đầu"**.
- **Tiến độ:** "Cân xu hướng 68,6 kg" đổi thành "Cân nặng trung bình 68,6 kg". Chú thích biểu đồ: "Chấm: từng lần cân · Đường: cân nặng trung bình · Vùng mờ: nơi cân nặng có thể tới sau 8 tuần".

**Câu hỏi khi số lệch nhiều** (`WeighInSheet`):
- Thay cả đoạn "cân tham chiếu" bằng: "56 kg khác khá xa các lần cân gần đây (khoảng 68,6 kg). Nếu cân đúng là số này, Forge sẽ tính lại từ 56 kg. Nếu không chắc, hãy cân lại."
- Nút: "Đúng, lưu 56 kg" và "Cân lại".

### D.2 Quy tắc engine: lần cân đã xác nhận bắt đầu lại trung bình [Claude]

Chuỗi cân trung bình (điểm 1–4) không lưu trạng thái riêng: mọi thứ suy ra từ `status === "confirmed"` của từng lần cân. Sửa cân hôm đó về một số bình thường (status thành `ok`) là chuỗi trung bình trở lại như cũ. Riêng chỉ tiêu (điểm 5) có ghi một dòng, xem ở đó.

1. **`weightTrend`:**
   - Các lần cân được tính chia thành từng đoạn. Mỗi đoạn mới bắt đầu ở một lần cân `confirmed`.
   - Đoạn đầu giữ luật cũ: bắt đầu từ lần cân thứ 3, lấy trung bình 3 lần đầu.
   - Mỗi đoạn sau bắt đầu ngay ở ngày xác nhận, với trung bình = đúng số đó. Không cần 3 lần cân, vì người dùng đã xác nhận số này.
   - Không nội suy ngày qua chỗ nhảy: đoạn trước dừng ở lần cân cuối của nó.
   - Điểm đầu đoạn có cờ `restart: true`, để `LineChart` vẽ một nét mới.
2. **`outlierRef`** đọc trung bình mới. Vì vậy 56,2 kg hôm sau là `ok` và không hỏi lại mỗi sáng.
3. **`trendRate`** trả null cho tới khi đoạn hiện tại đủ 14 ngày. Không hiện "giảm 6 kg mỗi tuần", và cảnh báo `fast_loss` không bị kích hoạt sai.
4. **`evaluateWeek`:** một lần cân `confirmed` trong cửa sổ cũng bắt đầu lại cửa sổ như khoảng trống quá 7 ngày (spec §8.1). Kết quả là trạng thái calibrating:
   - Đã học mức giữ cân (không rebase): `readyFrom = mondayOnOrAfter(ngày nhảy + minSpanDays)`, tức + 14 ngày.
   - Chưa học (có rebase ở điểm 5, `largeChangeDay` = ngày nhảy): cửa sổ bắt đầu từ ngày nhảy + `transitionDays`, nên `readyFrom = mondayOnOrAfter(ngày nhảy + 7 + 14)`. Huber không bao giờ đọc chỗ nhảy thành tốc độ giảm cân. `ratePct` của các tuần sau cũng sạch, nên `fast_loss` đúng.
5. **Chỉ tiêu:**
   - `POST /api/weigh-ins` gọi `rebaseTargets` trong cùng transaction khi dòng vừa lưu là `confirmed`, hoặc khi nó thay một dòng `confirmed`.
   - Luật giống hệt khi sửa hồ sơ (Phần 2): còn dùng mức calo giữ cân theo công thức thì tính lại từ cân mới. Đã học được mức giữ cân từ số cân thì giữ mức đó; cửa sổ check-in đã bắt đầu lại (điểm 4) và khoảng ±15% đọc cân mới ở mỗi request.
   - Đạm g/kg và các trần đã đọc `ctxNow.weightKg` ở mỗi request, nên tự theo 56 kg.
   - Lý do: spec §8.1 tính mức giữ cân ban đầu bằng "cân ở lần cân gần nhất". Một lần nhảy được xác nhận là một sửa đổi về cơ thể, cùng loại với sửa hồ sơ.
   - Hệ quả có chủ ý: dòng `goal_change` của hôm đó được ghi đè tại chỗ (một dòng mỗi ngày). Sửa lại về 69,8 kg thì chỉ tiêu được tính lại từ 69,8 kg, nhưng việc làm quen lại từ hôm nay vẫn giữ: `largeChangeDay` vẫn là hôm nay. Chuyện này hiếm, và cái giá chỉ là chờ thêm vài tuần.

**`lastWeighIn`** (mới trong `TodayTargets`): dòng `weigh_ins` mới nhất theo ngày, **bất kể status**, kèm `day` và `status`. Thẻ cân nặng hiện số này làm số lớn. Nếu nó là `excluded`, thẻ hiện dòng "Chưa tính vào trung bình. Chạm để xác nhận." (D.1), kể cả khi lần cân đó là hôm qua. Chạm vào thì mở sheet với số đó (chỉ xác nhận được cho hôm nay; ngày cũ thì nhắc "Cân lại sáng nay").

**Ẩn số** ở thẻ cân nặng: số lớn, số trung bình và tốc độ đổi thành `shown()`; đường nhỏ 30 ngày không vẽ (spec §4 và §8.7: đường cân trên Hôm nay là đúng thứ mà chế độ này phải giấu).

**Test** (`packages/engine/test/weight.test.ts`, `checkin.test.ts`, API `nutrition.test.ts`):
- Sáu lần cân quanh 70 kg rồi 56 kg `confirmed`: trung bình cuối là 56. Các điểm trước giữ nguyên. Không có điểm nội suy giữa hai đoạn.
- `outlierRef` ngày hôm sau ≈ 56. Lưu 56,2 kg thì status là `ok`.
- `trendRate` null cho tới ngày thứ 14 của đoạn mới.
- `evaluateWeek` với lần nhảy trong cửa sổ: trạng thái calibrating. `readyFrom` được ghim riêng cho hai nhánh: đã học (+14 ngày) và chưa học (+7 +14 ngày).
- Sửa hôm đó về 69,8 kg: chuỗi trung bình giống hệt lúc chưa nhảy.
- Hai lần nhảy được xác nhận: ba đoạn.
- API: chưa học mức giữ cân thì xác nhận tạo dòng `goal_change` hôm nay với `weightKg` 56; đã học thì các dòng không đổi; `targets/today` trả `lastWeighIn.kg = 56`.

### D.3 Hướng dẫn viết lời tiếng Việt (áp cho mọi chuỗi người dùng thấy)

**Phạm vi:**
- `apps/web/src`: mọi màn, sheet, thông báo, `aria-label`, `alt`.
- `apps/api/src`: các thông báo lỗi `HTTPException` và `readBody`, `push/messages.ts`, prompt của `ai/weekly-note.ts`.
- `packages/content`: thẻ `evidence.ts`, `topics/*`, `explain.ts`, tên và gợi ý bài tập.
- Nhãn `acceptNote` của engine.

**Cách viết:**
- Nói như với một người bạn: câu ngắn, mỗi câu một ý, động từ chủ động.
- Nói cái người dùng làm hoặc thấy, không nói tên thuật toán.
- Nút nói đúng việc nó làm, bắt đầu bằng động từ: "Nhập cân nặng hôm nay", "Ghi bữa ăn", "Xóa khỏi hôm nay".
- Giữ nguyên ý và mọi câu an toàn, chỉ đổi chữ. Ví dụ: "không thay thế tư vấn y tế", 115, "hỏi bác sĩ".
- Không dịch từng chữ từ tiếng Anh. Số theo kiểu Việt ("1.240", "56,2").

**Từ cấm trong giao diện, và chữ thay:**

| Trước | Sau |
|---|---|
| Cân xu hướng / xu hướng cân | Cân nặng trung bình |
| Cân hôm nay (nút) | Nhập cân nặng hôm nay / Sửa cân nặng hôm nay |
| Số lúc bắt đầu | Cân nặng lúc bắt đầu |
| cân tham chiếu | các lần cân gần đây |
| Đang hiệu chỉnh theo cân nặng của bạn. | Forge đang làm quen với cơ thể bạn: cân thêm vài sáng nữa để chỉ tiêu sát hơn. |
| mức duy trì (học được) | lượng calo giữ cân (Forge tính từ số cân của bạn) |
| thâm hụt / ăn dư | ăn ít hơn / nhiều hơn mức giữ cân |
| sàng lọc (sức khỏe) | câu hỏi sức khỏe lúc đầu |
| dự báo | có thể, ước đoán |
| Chưa có dự báo: Forge chỉ dự báo khi đang dùng mức duy trì học từ ít nhất 3 tuần cân đều, và chỉ tiêu không bị giữ vì sàng lọc hay vì đang chờ bạn kiểm tra lại. | Chưa đoán được cân nặng 8 tuần tới. Forge cần bạn cân đều khoảng 3 tuần để biết mỗi ngày bạn đốt bao nhiêu calo. (Nếu chỉ tiêu đang giữ vì câu hỏi sức khỏe hoặc đang chờ bạn xem lại cách ăn, cách cân, thì nói đúng lý do đó trong một câu riêng.) |
| Buổi tới: hiệu chỉnh mức tạ | Buổi tới: thử tạ để tìm mức hợp |
| hiệp hiệu chỉnh / tuần hiệu chỉnh | hiệp thử tạ / tuần thử tạ |
| e1RM | Sức nâng tối đa (ước tính): mức tạ bạn có thể nâng đúng 1 lần |
| RIR, "@ RIR 2" | "còn dư 2 lần"; câu hỏi: "Còn làm thêm được mấy lần?" |
| deload | tuần tập nhẹ |
| sRPE / độ nặng 1–10 | Buổi này nặng cỡ nào? (1–10) |
| khối lượng tập | số hiệp mỗi tuần |
| tăng tải | tăng tạ |
| plyometrics | bật nhảy |

**Ngoại lệ:**
- Thẻ thư viện được ghi thuật ngữ gốc **một lần, trong ngoặc**, sau chữ thường, để người muốn tra cứu tìm được. Ví dụ: "còn dư mấy lần (RIR)", "tuần tập nhẹ (deload)".
- Prompt nhận xét tuần liệt kê các từ cấm cho AI. `acceptNote` loại câu có từ cấm.

**Kiểm tra chạy được:** thêm `apps/web/test/copy-words.test.ts`.
- Test đọc các file nguồn trong phạm vi trên. Test chỉ xét **nội dung chuỗi** (`"…"`, `'…'`, `` `…` ``) có ít nhất một chữ cái tiếng Việt có dấu. Cách này bỏ qua tên biến và `rule_id` như `deload.scheduled`, `rir`, `e1rm.ts`, mà vẫn bắt mọi chuỗi giao diện.
- Test báo lỗi khi gặp từ cấm (không phân biệt hoa thường): `xu hướng`, `hiệu chỉnh`, `mức duy trì`, `sàng lọc`, `dự báo`, `tham chiếu`, `thâm hụt`, `\bdeload\b`, `\be1RM\b`, `\bRIR\b`, `\bsRPE\b`.
- Có một danh sách ngoại lệ ghi rõ lý do: dạng "(RIR)" ngay sau chữ thường trong thẻ, và hằng số từ cấm trong prompt và `acceptNote`.
- Test nào ghim chuỗi cũ thì sửa theo chuỗi mới.

---

## C. Thứ tự làm và nghiệm thu

**Thứ tự** (mỗi bước một hoặc vài commit, `pnpm check`, `pnpm typecheck`, `pnpm -r test` và `pnpm --filter @forge/web build` xanh trước khi qua bước sau):
1. **D.2 engine và API cân nặng**, kèm test. Việc nhỏ, và là lỗi chủ dự án đang thấy.
2. **D.1 thẻ cân nặng và `WeighInSheet`:** nhãn mới, `lastWeighIn` và `recentWeighIns`.
3. **Ghi món, phía sau:**
   - `foods.json` (Đà Nẵng trước) và test nội dung.
   - `normalizeVi`, `searchFoods`, `nutrientsFor`.
   - Bảng và migration `food_log_items`.
   - Op `food.*` trong sync.
   - `/food/today` và `/food/recent`.
   - `/food/parse` với gateway giả.
4. **Ghi món, phía trước:** `FoodLogSheet`, Món quen, Tự nhập, Hoàn tác, món chờ gửi đọc từ outbox, bản lưu khi mất mạng.
5. **Token, chế độ tối, font**: B.1, B.2, thay toàn bộ màu viết cứng.
6. **Hôm nay** theo B.4, gồm vòng tròn, hero, các ô, `/api/stats.days` và chuyển động.
7. **Tuần, Tiến độ, Thư viện, Cài đặt, các sheet, màn tập, onboarding.** Áp hướng dẫn lời văn D.3 cho từng màn ngay lúc làm màn đó, vì làm riêng một vòng lời văn sẽ đụng cùng file.
8. **Rà lời văn lần cuối** cho API và `packages/content`, rồi bật `copy-words.test.ts`.

**Nghiệm thu.** Người duyệt chụp màn hình trên WebKit cỡ iPhone (390 × 844), ở **cả sáng lẫn tối**:
- Năm tab.
- Hôm nay trong năm trạng thái:
  - chưa ghi món nào;
  - có 3 món, trong đó một món ước tính;
  - đã đủ chỉ tiêu (vòng sang vòng thứ hai, không đỏ);
  - bật Ẩn số;
  - mất mạng.
- Sheet Ghi bữa ăn trong bốn trạng thái: trống có Món quen; đã gõ "1 tô phở bò thêm trứng" ra 2 món chọn sẵn; AI tắt hoặc lỗi ra kết quả tìm; form Tự nhập.
- Thông báo Hoàn tác sau khi thêm và sau khi xóa.
- Ca 56 kg: tài khoản thử có sáu lần cân quanh 70 kg, nhập 56 kg, xác nhận. Sau đó Hôm nay hiện "Hôm nay · 56 kg" và trung bình 56 kg, Tiến độ có nét mới, sáng hôm sau nhập 56,2 kg không bị hỏi lại.
- Màn tập và một màn onboarding ở chế độ tối.
- Một lần bật "Giảm chuyển động": không có gì chuyển động.

Người duyệt kiểm thêm:
- Không chuỗi nào trong ảnh chụp dùng từ cấm ở D.3.
- Không chữ nào dưới 4,5:1.
- Không chỗ chạm nào dưới 44 px.
- Thanh trạng thái iPhone đọc được ở cả hai chế độ.
