# Forge: luật giao diện

Luật UI của `apps/web`, gom về một chỗ cho người (hoặc agent) sửa giao diện lần tới. Nội dung rút từ code ngày 2026-11-03: `src/styles.css`, `src/components/ui.tsx`, `test/design-gate.test.ts`, `test/copy-words.test.ts` và `test/scroll.test.ts`. Lý do đằng sau từng luật lấy từ `reports/Mẹo thiết kế giao diện premium.md` và `research_notes/Mẹo thiết kế giao diện premium/`; báo cáo cũ hơn code ở vài chỗ (kính, nét icon, `.num`), khi đó theo code. Khi code, test và file này lệch nhau thì code và test đúng. Muốn đổi một luật, sửa cả ba trong cùng một commit.

## 1. Nguyên tắc chung

- Mẫu là Apple Fitness và Health trên iOS 27, và chủ yếu nhìn ở chế độ tối. Cứ chép thoải mái bố cục, tỉ lệ và màu hệ thống. Không đồ lại hình vẽ của Apple, không nhét ảnh chụp màn hình vào app.
- Nền iOS gồm: font hệ thống (`--font-ios`), thang chữ HIG, card phẳng không bóng, tiêu đề lớn canh trái, control kính nổi.
- Mỗi màn là một `TabPage` (h1 duy nhất `.t-large`), rồi các `Section`, mỗi section là card xám. Con số luôn đi kèm một câu bằng chữ, và không chấm điểm.
- Trước khi viết mới, tìm trong `components/ui.tsx`, `lib/classes.ts` và `components/icons.tsx` xem đã có chưa. Không thêm dependency (thư viện icon, biểu đồ, animation hay font).
- Phải chạy trên cả hai máy: iPhone của chủ (iOS 27) và iPhone X của bạn chủ (iOS 16). Tính năng mới hơn chỉ được làm đẹp thêm, không được là điều kiện để màn hình chạy đúng.

## 2. Màu

Token nằm trong `@theme` của `styles.css`. Lớp `.dark` đổi giá trị, và `index.html` gắn `.dark` lên `<html>` theo cài đặt sáng/tối của máy ngay trước lần vẽ đầu. Luôn dùng utility của token (`bg-card`, `text-text-2`), không viết mã màu tay.

| Token | Dùng cho |
|---|---|
| `bg-bg` | nền trang |
| `bg-card` · `bg-card-2` | mọi card, chỉ một màu xám · ô phụ đặt trong card |
| `bg-sheet` · `bg-sheet-card` | nền sheet · card và list trong sheet (`SHEET_LIST`, `useInSheet()`, prop `sheet` của `LinkRow`/`ActionRow`) |
| `text-text` · `text-text-2` · `text-text-3` | tiêu đề và nhãn · mọi chữ phụ, kể cả placeholder · chỉ chevron, vòng tròn trống, ngày chưa tới (không đạt AA: 2,5:1 tối, 1,7:1 sáng, nên không dùng cho chữ phải đọc) |
| `border-separator`, `bg-fill`…`bg-fill-4` | hairline · nút xám, pill của tab đang chọn (`fill-3`), `:active` của `.row` (`fill-4`) |
| `bg-tint` · `text-ink` (cam) | chỉ cho hành động: nút, hàng ghi hay đổi dữ liệu (`ActionRow`), action ở header `Section`, tab đang chọn. Hàng dẫn sang màn khác và hàng mở phần giải thích không dùng cam (mục 4) |
| `text-destructive` | chỉ cho hành động phá dữ liệu |
| `bg-tile-*` | ô 29px của `IconTile` trong Cài đặt. Đây là bảng màu riêng: `tile-red` không phải màu huỷ |
| `bg-zone-low/-lowish/-ok/-watch/-high` | chỉ trên thước đo cơ thể ở Tiến độ (vàng tới đỏ) |

Mỗi chỉ số có đúng một màu, giống nhau trên mọi màn, cho glyph, số lớn, đơn vị, vòng, thanh và biểu đồ:

| Chỉ số | Glyph, vạch, vòng | Chữ và số trên card | `Tone` trong `ui.tsx` |
|---|---|---|---|
| Calo ăn vào | `nutrition` (xanh lá) | `nutrition-text` | `kcal` |
| Đạm | `protein` (tím) | `protein-text` | `protein` |
| Tập | `training` (xanh dương) | `training-text` | `workout`, `streak` |
| Cơ thể | `body` (xanh ngọc) | `body-text` | `weight` |
| Ngủ | `sleep` (chàm) | chưa có `-text`; dùng `text-sleep` | (không có) |

- Dùng `TONE_TEXT[tone]` cho glyph và vạch, `TONE_FIGURE[tone]` cho số. `IconDisc` và `CardHeader` đã làm sẵn việc này.
- Mỗi card chỉ tô màu một con số chính (số lớn `t-metric*`) cùng glyph, vòng, thanh và đường biểu đồ của nó. Số nằm trong hàng, bảng hay câu dùng `text-text` kèm `.num`; nhãn và tên (tên chỉ số, tên bài tập) luôn là `text-text`, màu chỉ số nằm ở glyph đứng trước. Khi mọi con số đều có màu thì không số nào nổi lên, và chữ có màu trông như link (2026-11-11).
- Bản `-text` chỉ khác ở chế độ sáng: nó đậm hơn để đạt AA trên card trắng. `training-text` còn phải đạt AA trên nền trang `#f2f2f7` (số phút ở Tuần này nằm ngoài card): `#1a62d9`, 4,96:1. `test/contrast.test.ts` tính lại các tỉ lệ này từ `styles.css`. Ở chế độ tối nó trùng với màu gốc (trừ khi bật Increase Contrast, xem dưới).
- Cam có hai vai. `#c2410c` là nền dưới chữ trắng (5,18:1 ở cả hai chế độ). Chữ và glyph cam dùng `text-ink`, ở chế độ tối là `#ff9230`, vì `#c2410c` chỉ đạt 3:1 trên card tối. `.dark .text-primary` kéo chữ cam của Konsta theo `ink`.
- Khi bật Increase Contrast (`prefers-contrast: more`), `text-2` đậm lên ở cả hai chế độ; `separator` chỉ đậm ở chế độ sáng; ở chế độ tối thêm `ink`, `training-text`, `protein-text` và `body-text` (`nutrition-text` giữ nguyên). Kính thành nền đặc. Màu chữ mới phải có giá trị cho nhánh này.
- Không báo trạng thái chỉ bằng màu: tab đang chọn có thêm pill `bg-fill-3`, mũi tên tăng/giảm luôn đi kèm chữ.
- Đồ ăn không bao giờ màu đỏ. Ăn quá chỉ tiêu không tô đỏ, và câu chữ không nói "vượt".

## 3. Chữ và số

| Class | Cỡ/dòng, độ đậm | Dùng cho |
|---|---|---|
| `.t-large` | 34/41, 700 | h1 của màn |
| `.t-title1` · `.t-title2` | 28/34 · 22/28, 700 | tiêu đề lớn · header `Section` kiểu dashboard |
| `.t-title3` | 20/25, 600 | tiêu đề phụ |
| `.t-head` | 17/22, 600 | tên card (`CardHeader`), header `Section list`, tiêu đề sheet |
| `.t-body` · `.t-sub` | 17/22 · 15/20, 400 | chữ thường, hàng list, ô nhập · dòng phụ |
| `.t-foot` · `.t-cap` · `.t-cap2` | 13/18 · 12/16 · 11/14 | chú thích dưới section · nhãn nhỏ · trục biểu đồ |
| `.t-metric` · `.t-metric-xl` | 28/34, 600 · 34/41, 700, rounded | số lớn trên card · số chính của màn |
| `.t-ring` | 24/29, 600, rounded | số đặt cạnh vòng ở Hôm nay |

- Không đặt cỡ chữ bằng tay kiểu `text-[11px]` tới `text-[39px]`. Ngoại lệ duy nhất là nhãn tab bar `text-[10px] leading-3`: nó nằm dưới khoảng gate quét và giữ đúng cỡ của iOS.
- Không letter-spacing và không chữ hoa toàn bộ. WebKit đã dàn chữ SF y như Core Text.
- Số lớn dùng SF Pro Rounded (`--font-rounded`), như Fitness. Số nào thay đổi hoặc xếp thành cột thì thêm `.num` (tabular-nums); `.t-metric*` và `.t-ring` đã có sẵn. Đơn vị nhỏ hơn số và cùng màu chỉ số, cách số bằng một dấu cách thật nằm trong chính span đơn vị (`{" kg"}`), không chỉ bằng margin: thiếu nó thì trình đọc màn hình và chữ chép ra thành "0tuần", "55,4kg".
- Viết số kiểu Việt bằng `numberVi()` ("1.240", "56,2") và `formatSigned()` ("+0,6") trong `lib/numbers.ts`. Không dùng `toFixed` để hiển thị.
- Chữ có dấu chồng tầng (Ẫ, Ặ, Hồ) cần line-height khoảng 1,2 trở lên. `.t-cap2` vì thế lấy dòng 14px thay cho 13px của HIG. `TabPage` có `pt-5` để dấu trên tiêu đề không lọt vào mép mờ của thanh trên. Chỉ dùng `leading-none` cho glyph như "+" hay "−", không cho chữ.
- `text-wrap: balance` (tiêu đề) và `pretty` (thẻ `p`) chỉ để làm đẹp. iPhone X bỏ qua chúng, nên đừng để bố cục phụ thuộc vào chúng.

## 4. Thẻ, khoảng cách, bo góc

- Lề màn là `--margin`: 16px, và 20px khi màn rộng từ 430px. Card, list inset và header đều canh theo nó (`mx-[var(--margin)]`). List inset của Konsta cũng bị ép theo (`.k-list.ml-safe-4`).
- Card dùng `Panel` (`rounded-3xl bg-card p-4`, `my-6`). Ô nửa bề ngang ở Hôm nay dùng `TILE`. Không bóng, không viền, không sọc màu cạnh trái.
- `Section` đặt header bên ngoài card, thẳng hàng với chữ bên trong (`px-[calc(var(--margin)+16px)]`). Mặc định header kiểu dashboard (`t-title2`). Prop `list` cho header kiểu Cài đặt (`t-head text-text-2`). `action` nằm bên phải, `footer` là chú thích `t-foot`. `GroupTitle` chỉ còn cho màn cũ.
- Đầu card dùng `CardHeader`: glyph 17px theo màu chỉ số, tên `t-head text-text`, và action tuỳ chọn. Một tile dẫn sang màn khác có `ChevronCircle`.
- List tự dựng gồm `.rows` (card 24px, hairline giữa các hàng, thụt 16px) và `.row` (cao tối thiểu 44px, `:active` đổi nền). Một hàng dẫn sang màn khác dùng `LinkRow` (chữ `text-text` kèm chevron, như hàng của Cài đặt iOS). Một hàng làm việc ngay dùng `ActionRow` (chữ tint, không chevron). Phần giải thích của một card ("Tìm hiểu thêm về …", "Cách Forge …") là hàng cuối nằm trong chính card đó, dùng `MoreRow`: glyph ⓘ, chữ `t-sub text-text-2`, chevron, dưới một hairline (`padded` cho card `p-4`). Không đặt nó thành card riêng và không tô cam: cam chỉ còn nghĩa "bấm vào đây để làm một việc" (2026-11-11; trước đó mọi hàng bấm được đều cam, nên việc chính của màn không nổi lên). Form dùng `FieldRow` đặt trong `List`. Link nằm trong chữ dùng `LINK_BUTTON`, nút chọn chưa chọn dùng `CHOICE`.
- Segmented control dùng `Segmented strong` của Konsta, và `styles.css` vẽ lại nó theo iOS ở cả hai chế độ: nền `fill-3`, ô đang chọn màu `--color-thumb` (trắng ở chế độ sáng, `#636366` ở chế độ tối), chữ đang chọn `text-text` semibold. Không tự đặt màu cho từng control. Câu hỏi chưa ai trả lời mà Forge đã ngầm định một đáp án thì thêm class `seg-assumed`: đáp án ngầm định nằm trên ô nhạt, phẳng, `aria-pressed` vẫn là `false` (2026-11-11; trước đó ô chọn ở chế độ tối là khối `#ccc` chữ đen, và câu hỏi chưa trả lời trông như bị tắt).
- Mọi vùng chạm từ 44pt trở lên (`min-h-11`, hoặc `size-11` như `GlassButton`).
- Bo góc đồng tâm: bo bên trong = bo bên ngoài − padding. Phần tử con không bao giờ tròn hơn cha.

| Phần tử | Bo |
|---|---|
| Card, list inset (`.rows`) | 24px (`rounded-3xl`) |
| Thứ nằm trong card `p-4` · card `p-3` | 8px (`rounded-lg`) · 12px (`rounded-xl`) |
| Ô nhập, nút xám trong dòng, nền segmented control | 12px (`rounded-xl`) |
| Ô đang chọn của segmented control (nền 12px, đệm 2px) | 10px |
| Ảnh hoặc hero đứng riêng ngoài card (`ExerciseCover` ở màn buổi tập), thứ trong card `p-2` | 16px (`rounded-2xl`) |
| `IconTile` 29px · menu + | 7px · 26px |
| Tab bar, nút kính, chip, pill | `rounded-full` |

- Biểu đồ chỉ có một kiểu, `LineChart`: dữ liệu là thứ đậm nhất. Lưới ngang đứt nét mảnh, không có lưới dọc (mỗi ngày một vạch ngắn dưới khung), tối đa bốn nhãn ngày, chấm rời nhạt hơn đường (r 2, 45%), điểm cuối có nhãn giá trị (`endLabel`), dải nền (`behind`) cắt theo bo 8px. Dưới ba điểm thì không vẽ biểu đồ: dùng `TwoPoints`, hai con số và mức thay đổi ("57 → 56,1 kg", "-0,9 kg") (2026-11-11).
- `corner-shape: squircle` chưa có trên Safari nào, kể cả iOS 27. Dùng `border-radius` thường, không polyfill.
- Bóng chỉ dành cho lớp nổi (kính, menu). Ở chế độ tối, chiều sâu đến từ nền sáng dần: `bg` (đen), rồi `card`, rồi `card-2`/`sheet-card`.

## 5. Icon và ảnh

- Icon là component SVG vẽ tay trong `components/icons.tsx`: lưới 24, `strokeWidth` 1.8, đầu và góc tròn, `currentColor`, `aria-hidden`. Nét 1.6 quá mảnh khi đứng cạnh chữ semibold. Cần glyph mới thì thêm path vào file đó. Không dùng thư viện icon, không dùng emoji làm icon.
- Glyph đặc (`Solid`, các `*FillIcon`, như `.fill` của SF Symbols) dùng cho tab bar (iOS tô đặc mọi glyph tab), dấu đã xong (`CheckCircleFillIcon`), và dấu cùng nút play của buổi tập (`DumbbellFillIcon`, `PlayFillIcon` trên card buổi tập; `DumbbellFillIcon` trong sheet kết thúc). Còn lại là icon nét; trong đó chỉ có vài chi tiết đặc nhỏ, như ngũ giác của quả bóng hay tâm của bia.
- Cỡ: 17px cạnh tên card, 18px trong `IconTile`, 20px trong nút kính, 26px trên tab bar.
- Icon luôn chỉ để trang trí. Tên của hành động nằm ở chữ bên cạnh, hoặc ở `aria-label` của nút.
- Ảnh bài tập dùng `ExerciseCover`: mặc định 3:2, `object-cover`, phủ kín khung. Khi không có ảnh hoặc ảnh lỗi, nó hiện quả tạ trên nền `bg-training/15`. Thumbnail `lg` và `sm` của `ExerciseImages` cũng 3:2 `object-cover`. Chế độ `loop` hiện trọn ảnh theo đúng tỉ lệ của ảnh.
- Không bao giờ để dải trắng quanh ảnh: không `object-contain` trên nền trắng, không đặt ảnh 3:2 vào khung 4:3 (4bc6fe7). Ảnh chỉ để trang trí thì `alt=""`.

## 6. Chuyển động và phản hồi chạm

- Konsta đã tắt ô xám khi chạm của Safari, nên mọi nút của Forge phải tự có phản hồi:
  - `press-dim` cho nút và link thường: mờ xuống 0,55.
  - `press-sink` cho control kính và tile: thu về 0,94. Khi bật Reduce Motion thì chỉ mờ. Trong thanh trên nó không thu, vì capsule của Konsta đã tự nở.
  - Hàng list dùng `.row`.
  - Cả hai class đổi ngay khi ấn và trả lại trong 150ms ease-out khi nhả.
- Chỉ animate `transform` và `opacity`. Ngoại lệ là vòng ở Hôm nay animate `stroke-dashoffset`, một lần. Không animate `width` hay `height`: thanh tổng kết trượt bằng `transform` (45afabe).
- Mọi hiệu ứng chạy một lần và nằm dưới `prefers-reduced-motion: no-preference` (hoặc `motion-safe:`):

| Class | Thời gian | Khi nào |
|---|---|---|
| `.bar-grow` · `.ring-fill` | 600 · 900ms | cột biểu đồ mọc lên · vòng quét từ 12 giờ, một lần |
| `.record-pop` | 300ms | card kỷ lục mới, ngay sau hiệp vừa ghi |
| `.menu-in` · `.bubble-in` | 180 · 220ms | menu + mở ra từ nút · tin mới trong Hỏi Forge |

- `bar-grow` và `ring-fill` dựa vào `@starting-style` (Safari 17.5). iPhone X hiện ngay trạng thái cuối, và như vậy là đúng.
- Không có chuyển động liên tục, trừ hai trường hợp có lý do. `.typing-dot` chỉ chạy khi Forge đang đọc. `.pose-loop` thay GIF cho ảnh tư thế; khi bật Reduce Motion, hai ảnh đứng yên cạnh nhau.
- Phản hồi giao diện dưới khoảng 300ms, ease-out, không phóng ra từ `scale(0)`. Card không có hiệu ứng xuất hiện và không hiện lần lượt. Chỉ ăn mừng ở cột mốc thật, không ăn mừng mỗi món ăn.
- Không gắn animation vào sự kiện cuộn. Ngoại lệ duy nhất là `Navbar transparent` của Konsta: nó tự đổi opacity của tiêu đề nhỏ theo cuộn. Giữ nguyên. `large`/`medium` cộng thêm transform nên không dùng. Safari thường chỉ vẽ khoảng 60 fps, nên canh nhịp theo 60 fps. Web trên iOS không rung được (`navigator.vibrate` không có). View Transitions không bắt buộc; nếu dùng thì phải kiểm tra `document.startViewTransition` trước khi gọi.

## 7. Kính mờ và cuộn

- `.glass` (nền đặc khoảng 86%, blur 10px, không saturate) chỉ dành cho control đứng yên khi nội dung cuộn bên dưới: tab bar, nút trên thanh trên (`GlassButton`, `GlassLink`, `GlassGroup`), thanh dưới màn tập, banner. Không bao giờ đặt nó trên card hay nội dung cuộn. `.menu-glass` chỉ dùng khi menu + đang mở, trên trang đứng yên.
- Mỗi lớp `backdrop-filter` phải lọc lại ở mọi khung hình khi trang cuộn bên dưới, và A11 của iPhone X là GPU yếu nhất. Konsta tự vẽ blur ở thanh trên (một dải 2px và capsule); `styles.css` đã tắt chúng, đừng bật lại. Không dùng `<Tabbar>` của Konsta, vì nó vẽ một dải blur cao. Thanh trên là `Navbar transparent` với nền `bg-bg` mờ dần, không blur. Không dùng `large`, vì nó ghi transform ở mỗi lần cuộn.
- Tab bar có mép cuộn riêng như thanh trên: `.tabbar-fade` (trong `TabBar.tsx`) là một lớp `bg-bg` đứng yên dưới tab bar, đặc ở sau thanh và mờ dần tới 36px phía trên nó bằng `mask-image`, không blur. Nhờ vậy tiêu đề cuộn tới đáy không còn đọc xuyên qua lớp kính 82 đến 86% (2026-11-11). Đừng thay nó bằng `backdrop-filter` mạnh hơn, và đừng đặt mask lên chính `.k-page`: lớp cuộn sẽ phải vẽ lại qua mask ở mọi khung hình.
- Trang cuộn trong `.k-page`, không phải `window`, và `window` luôn ở vị trí 0. Bản sửa d59e9c1 dựa trên điều đó:
  - Không gắn listener `scroll` lên `window`, không dùng `animation-timeline: scroll()` ở gốc.
  - Không ghi lên `<html>` ở mỗi lần cuộn. `trackKeyboard` (`lib/selectNumber.ts`) chỉ ghi `--kb`/`--vvh` khi giá trị đổi.
  - Không `overflow: hidden` trên `html`, `body` hay `:root`, kể cả khi mở sheet: trên simulator nó làm trang đứng cứng.
  - `.k-page` giữ `overscroll-behavior-y: contain`. Không có nó, cú vuốt quá cuối trang truyền ra `window`, và iOS giữ trang đứng yên tới khi nảy xong.
- `.k-app` dùng `min-height: 100dvh` (7110b71). `100vh` trên iPhone cao hơn phần đang hiện (tab Safari 836 so với 796; standalone trên sim iOS 27 là 956 so với 894), nên card cuối bị nằm dưới tab bar. Chiều cao cả màn dùng `dvh` hoặc `--vvh`, không dùng `vh`.
- Test khoá các luật này: `test/scroll.test.ts` (overscroll, dvh, không khoá overflow) và `test/select-number.test.ts` (biến bàn phím chỉ ghi khi đổi), từ abd06cd (overscroll, overflow) và 7110b71 (dvh).
- Sheet luôn đi qua `ModalSheet`. Nó lo focus và `aria-modal`, và dùng `--kb` để nằm trên bàn phím. Phần thân sheet dùng `max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto`. `85vh` ở đây chỉ là trần; `--vvh` kẹp nó khi bàn phím mở, nên được phép.

## 8. Chữ trên giao diện

- Viết tiếng Việt thường ngày, câu ngắn, mỗi câu một ý. Nói việc người dùng làm được. Khi chưa chắc thì nói "nhiều khả năng".
- Danh sách cấm là `JARGON` trong `packages/engine/src/note.ts`. `copy-words` quét mọi chuỗi có chữ Việt có dấu trong `apps/web/src`, `apps/api/src`, `packages/content/src` và `packages/engine/src`. Các từ bị cấm: xu hướng, hiệu chỉnh, mức duy trì, sàng lọc, dự báo, tham chiếu, thâm hụt, deload, e1RM, RIR, sRPE, ăn chênh, quy ước tự đặt, mức vận động là, Ngưỡng tự đặt.
- Card Thư viện (`packages/content`) được ghi một lần, trong ngoặc, ngay sau cách nói thường, đúng bốn thuật ngữ gốc `(RIR)`, `(deload)`, `(e1RM)`, `(sRPE)`: "còn dư mấy lần (RIR)", "tuần tập nhẹ (deload)". Từ cấm khác trong ngoặc vẫn trượt test.
- Một nhận định trên màn hình gồm tiêu đề, độ chắc và đúng một câu (câu đầu, chữ `text-text`), kèm hình nhỏ nếu có (thanh, bảng). Các câu còn lại (con số, cách tính) mở trong sheet qua "Xem cách tính": dùng `Reading` và `ReadingSheet` (`components/Reading.tsx`), sheet in mỗi câu một dòng. Không để đoạn chữ xám 8 đến 13 dòng trên card (2026-11-11).
- Trên một màn, tên màn không lặp lại trong tên từng section: Hôm nay có "Việc cần làm", "Chỉ tiêu", "Bữa ăn" (trước là "Việc hôm nay", "Chỉ tiêu hôm nay", "Bữa hôm nay": chín lần "hôm nay" trên một màn). Không để nhãn tiếng Anh khi có từ Việt quen dùng ("Bật nhảy", "Bụng" trên card buổi tập), và không viết câu kiểu máy in log ("Đã tập 0 buổi, kế hoạch 5 buổi: thiếu." thành "Chưa tập buổi nào, kế hoạch 5 buổi.").
- Hai chỗ nói về cùng một kế hoạch phải dùng cùng con số: tile "Chuỗi tuần" nói "cần 4 trong 5 buổi mỗi tuần" cạnh vòng "/ 5 buổi", không nói "đủ 4 buổi/tuần" (`streakLine` trong `Highlights.tsx`).
- Không dùng câu hỏi trần "Vì sao …?". Link nói rõ nó mở ra gì: "Tìm hiểu thêm về cân nặng trung bình", "Cách Forge chọn buổi tập này".
- Nút đóng và quay lại không có chữ. Đó là nút kính × và chevron, tên đặt trong `aria-label="Đóng"` hoặc `aria-label="Quay lại"` (`SheetTitle`, `BackLink`).
- Viết số kiểu Việt: "18,6", "2.580" (`numberVi`).
- Ẩn số: nút mắt (`GlassButton` có `aria-label` "Ẩn số" hoặc "Hiện số") bật `useHiddenNumbers()`. Mọi số cơ thể và ăn uống phải ẩn được khi `hidden`: qua `shown(text, hidden)` (hiện "•••"), hoặc bỏ hẳn số hay câu chứa nó (như `TodayChecklist`, `WeighInSheet`, `MeasureRow`). `whyReasons()` bỏ những câu mang số của người dùng, còn `NOTE_HIDDEN` thay nhận xét tuần. Màn mới có những số này phải làm theo y vậy.

## 9. PWA trên iPhone

- Manifest đặt `display: standalone`; iOS 16 cần nó, còn từ iOS 26 Safari tự mở trang trên màn hình chính như app. Bản standalone không có nút back của trình duyệt, nên màn nào được đẩy vào cũng phải có `BackLink`. Nếu màn được mở thẳng từ URL hay thông báo, `BackLink` đưa về Hôm nay.
- Standalone khác tab Safari ở chiều cao (mục 7), thanh trạng thái, và bộ nhớ riêng (phải đăng nhập riêng). Mỗi khi đổi chiều cao hay phần tử cố định, kiểm tra cả hai.
- Safe area: dùng `viewport-fit=cover` cùng `env(safe-area-inset-*)`. Tab bar cao 62px, đáy ở `max(8px, calc(env(safe-area-inset-bottom) - 13px))`. Thanh dưới màn tập có đáy ở `max(8px, env(safe-area-inset-bottom))`. Thanh trên dùng `--k-safe-area-top`. Phần đệm cuối trang là `--tabbar-space`. Phần tử cố định ở đáy phải cộng safe area.
- Thanh trạng thái lấy màu từ `theme-color` sáng/tối trong `index.html`. Bug WebKit 305546 (iOS 26.2 trở lên) biến nền thanh trạng thái thành bóng mờ khi chuyển trang SPA. Forge không sửa được, đừng mất công.
- Màn khởi động là các `apple-touch-startup-image` trong `index.html`, mỗi cỡ iPhone có một bản sáng và một bản tối, chỉ chiều dọc. `pwa-assets.config.ts` tạo chúng vào `public/splash/`. Có cỡ máy mới thì thêm vào cả hai file. `background_color` của manifest vẫn chỉ có màu sáng.
- `registerType: "prompt"`: người dùng tự chọn lúc tải bản mới, để không bao giờ đổi bản giữa buổi tập.
- Mức sàn là iPhone X chạy iOS 16.7.x. Tối thiểu phải từ 16.4, vì Tailwind v4 cần Safari 16.4. Trên iPhone X:

| Tính năng | iPhone X thấy gì |
|---|---|
| `text-wrap` balance/pretty (17.5/26), `@starting-style` (17.5) | xuống dòng thường; không có hiệu ứng vào |
| View Transitions (18) | không có; phải kiểm tra trước khi gọi, nếu không sẽ lỗi |
| `backdrop-filter` không tiền tố (18) | chỉ chạy bản `-webkit-`; Tailwind xuất cả hai |
| `light-dark()`, màu tương đối, scroll-driven animation, `content-visibility` | không có; dùng giá trị tĩnh trong token |
| `dvh`, `:has()`, `mask-image`, `env()` | chạy |

## 10. Những điều cấm

`test/design-gate.test.ts` quét mọi dòng `.ts`, `.tsx` và `.css` trong `apps/web/src`, trừ `routeTree.gen.ts`. Dòng mở đầu bằng `//`, `*`, `/*` hoặc `{/*` được bỏ qua. Dòng tiếp theo của comment nhiều dòng mà không có `*` đầu dòng (kiểu comment trong `styles.css`) vẫn bị quét, nên đừng viết các mẫu dưới đây ở đó.

| Mẫu bị chặn | Lý do |
|---|---|
| `uppercase` | nhãn chữ hoa không phải kiểu iOS, và khó đọc khi có dấu |
| `underline` | link iOS là chữ tint, không gạch chân |
| `tracking-*` | SF đã dàn chữ đúng; tracking thêm làm lệch |
| `bg-gradient-*`, `bg-linear-*` | card phẳng một màu; gradient là dấu hiệu UI rập khuôn |
| `card-in` | hiệu ứng card hiện lần lượt: chậm và rối |
| `(text\|bg\|fill\|stroke\|border)-(kcal\|workout\|weight\|streak)` | màu hoạt động cũ; giờ dùng `nutrition`, `protein`, `training`, `body` |
| `outline` đứng một mình | nút viền của Konsta; `outline-none` vẫn dùng được |
| `border-l-N` | sọc màu ở cạnh trái card |
| `text-[11px]` tới `text-[39px]` | cỡ chữ viết tay trong khi đã có class `.t-*` |
| chữ "Đóng"/"Quay lại" trên nút | theo HIG: × và chevron không có chữ, tên đặt trong `aria-label` |

Vòng và số rounded đã cố ý được đưa ra khỏi danh sách này (2026-11-03). Còn những điều cấm mà gate không bắt: `backdrop-filter` trên nội dung cuộn, bóng trên card, thêm dependency, màu đỏ trên đồ ăn, và sheet không đi qua `ModalSheet`.

## 11. Cách kiểm tra

Chạy từ gốc repo:

```sh
pnpm biome check <các file đã sửa>
pnpm tsc -b
pnpm vitest run apps/web/test/design-gate.test.ts apps/web/test/copy-words.test.ts \
  apps/web/test/scroll.test.ts apps/web/test/select-number.test.ts
pnpm vitest run
```

- Test component ghim class và tên truy cập; ví dụ `tabbar.test.tsx` ghim pill `bg-fill-3`. Đổi markup thì sửa assertion trong cùng commit. Chỉ xoá một assertion khi đã có assertion khác thay cho nó.
- Simulator: dùng sim iOS 27 "iPhone 18 Pro Max" (`ED35C890…`). Trên macOS 27.2, sim iOS 26.3 làm WebContent chết khi khởi động (màn xám), đừng debug nó. Chỉ boot một sim một lúc.
- Sau mỗi bản build: unregister service worker rồi tải lại, nếu không trang vẫn giữ asset cũ. Web Inspector: dùng Safari → Develop, hoặc `ios_webkit_debug_proxy` qua socket `webinspectord_sim` mới nhất.
- Duyệt cả tab Safari lẫn bản thêm vào màn hình chính (Share → Add to Home Screen). Xem ở chế độ sáng và tối, với Reduce Motion và Increase Contrast.
- Đơ khi cuộn: Web Inspector → Timelines → Rendering Frames. Bỏ tick từng rule `backdrop-filter` để so A/B. Chỉ tin số đo trên máy thật: máy của chủ trước, iPhone X sau.
