/** English lines for the InBody screen and its sheet, keyed by the Vietnamese they replace (see lib/i18n.ts). */
export default {
  // The screen: its states, the top bar and the 3D body.
  "Hiện số": "Show numbers",
  "Ẩn số": "Hide numbers",
  "Đang tải…": "Loading…",
  "Thêm kết quả InBody": "Add an InBody result",
  // Tiến độ's weight card: the newest scan's weight beside the scale's.
  "InBody {day} lúc {time}: {kg} kg, máy và giờ đo khác nên không tính vào trung bình.":
    "InBody {day} at {time}: {kg} kg, another scale and time of day, so not in the average.",
  "InBody là máy đo lượng cơ, mỡ và nước trong cơ thể, cho từng tay, chân và thân.":
    "InBody is a machine that measures the muscle, fat and water in your body, for each arm, each leg and the trunk.",
  "Thêm kết quả đầu tiên": "Add your first result",
  "Cần mạng để xem kết quả InBody.": "Connect to the internet to see your InBody results.",
  "Không tải được kết quả InBody.": "Couldn't load your InBody results.",
  "Cơ thể 3D": "3D body",
  Cơ: "Muscle",
  Mỡ: "Fat",
  "Mô hình vẽ từ số đo của lần gần nhất, không phải ảnh chụp. Chỗ chưa đo là ước tính; vai chưa đo thì ước từ vòng ngực.":
    "A model drawn from your latest scan, not a photo. Anything not measured is estimated; unmeasured shoulders are estimated from your chest.",

  // The scan's numbers, as the sheet names them.
  "Lần đo mới nhất": "Latest scan",
  "Cân nặng": "Weight",
  "Cơ xương": "Skeletal muscle",
  "Tỉ lệ mỡ": "Body fat",
  "Mỡ cơ thể": "Fat mass",
  "Calo lúc nghỉ": "Resting calories",
  "Mức mỡ nội tạng": "Visceral fat level",
  "Điểm InBody": "InBody score",
  "Nước trong cơ thể": "Body water",
  "Khoáng chất": "Minerals",
  "Khối không mỡ": "Fat-free mass",
  "Tỉ lệ eo/hông": "Waist-hip ratio",
  "Chỉ số cơ tay chân": "Limb muscle index",

  // Đánh giá: the server writes the lines in both languages; these are the frame.
  "Đánh giá": "Assessment",
  Tốt: "Good",
  "Nên để ý": "Keep an eye on",
  "Nên làm": "To do",
  "Tập trung": "Focus",
  "InBody đo bằng dòng điện nhẹ qua cơ thể nên có sai số: tỉ lệ mỡ có thể lệch 3–5 điểm và đổi theo lượng nước trong người. Muốn so hai lần đo thì nên đo cùng máy, cùng giờ trong ngày, trước khi ăn và chưa tập.":
    "InBody measures with a weak current through the body, so it has some error: body fat can be off by 3–5 points and shifts with how much water you hold. To compare two scans, use the same machine at the same time of day, before eating and before training.",

  // Từng vùng.
  "Từng vùng": "By body part",
  Vùng: "Part",
  "Tay trái": "Left arm",
  "Tay phải": "Right arm",
  Thân: "Trunk",
  "Chân trái": "Left leg",
  "Chân phải": "Right leg",
  "dưới chuẩn": "below normal",
  chuẩn: "normal",
  "trên chuẩn": "above normal",
  "Cơ: phần trăm so với mức chuẩn của máy, 90–110 % là chuẩn. Mỡ: phần trăm của lượng mỡ bình thường; máy chỉ ước tính mỡ từng vùng.":
    "Muscle: percent of the device's standard, 90–110 % is normal. Fat: percent of the usual fat; the device only estimates fat per part.",

  // Lịch sử.
  "Lịch sử": "History",
  "{name}: từ {from} tới {to} {unit}": "{name}: from {from} to {to} {unit}",
  "Thay đổi so với lần đo ngày {day}.": "Change since the scan on {day}.",
  "Đo thêm lần nữa để thấy thay đổi.": "Scan once more to see the change.",
  "{kg} kg · cơ {smm} kg · mỡ {pbf} %": "{kg} kg · muscle {smm} kg · fat {pbf} %",
  Xoá: "Delete",
  "Xoá lần đo {when}": "Delete the scan from {when}",
  "Xoá lần đo": "Delete scan",
  "Xoá lần đo {when}? Không lấy lại được.":
    "Delete the scan from {when}? It can't be brought back.",
  Huỷ: "Cancel",
  "Chưa xoá được lần đo.": "Couldn't delete the scan.",

  // Thêm kết quả InBody: the photo, the reading, the form to check.
  "Chụp thẳng cả tờ, đủ sáng, không bị lóa. Forge đọc các số để bạn kiểm tra trước khi lưu, và không giữ lại ảnh.":
    "Shoot the whole sheet straight on, in good light, without glare. Forge reads the numbers for you to check before saving, and doesn't keep the photo.",
  "Ảnh tờ kết quả InBody": "Photo of the InBody result sheet",
  "Chụp hoặc chọn ảnh": "Take or choose a photo",
  "Nhập tay": "Type it in",
  "AI đang tắt cho tài khoản này. Bạn vẫn nhập tay được các số trên tờ.":
    "AI is off for this account. You can still type in the numbers from the sheet.",
  "Cần mạng để đọc ảnh và lưu kết quả.":
    "Reading photos and saving results needs an internet connection.",
  "Không mở được ảnh này. Chụp lại, hoặc chọn ảnh khác.":
    "Couldn't open this photo. Take it again, or choose another one.",
  "Forge không đọc được tờ kết quả trong ảnh này. Chụp lại thẳng, đủ sáng, rõ cả tờ, hoặc nhập tay.":
    "Forge couldn't read a result sheet in this photo. Take it again straight on, in good light, with the whole sheet sharp, or type the numbers in.",
  "Forge chưa đọc ảnh được lúc này. Bạn vẫn nhập tay được các số trên tờ.":
    "Forge can't read photos right now. You can still type in the numbers from the sheet.",
  "Đọc ảnh lâu quá nên Forge đã dừng. Thử lại, hoặc nhập tay.":
    "Reading the photo took too long, so Forge stopped. Try again, or type the numbers in.",
  "Chưa đọc được ảnh.": "Couldn't read the photo.",
  "Ảnh quá lớn để gửi. Chụp lại, hoặc chọn ảnh khác.":
    "The photo is too large to send. Take it again, or choose another one.",
  "Forge chưa chắc các số này. Chỉ lưu khi đã so với tờ kết quả.":
    "Forge isn't sure of these numbers. Save them only after checking them against the sheet.",
  "Đang đọc tờ kết quả…": "Reading the result sheet…",
  "Thường mất 10–30 giây.": "This usually takes 10–30 seconds.",
  "So từng số với tờ kết quả, sửa chỗ sai rồi bấm Lưu. Để trống số không có trên tờ.":
    "Check each number against the sheet, fix any mistakes, then tap Save. Leave blank what the sheet doesn't show.",
  "Xem lại trước: Forge chưa chắc các số này": "Check these first: Forge isn't sure of them",
  "Các số đang ẩn. Hiện số để so với tờ kết quả.":
    "Your numbers are hidden. Show them to compare with the sheet.",
  "Hiện số để kiểm tra": "Show numbers to check",
  "Ngày đo": "Date",
  "Ngày giờ đo": "Date and time",
  "Máy đo": "Machine",
  "Số chính": "Main numbers",
  "Số khác": "Other numbers",
  "Cơ từng vùng": "Muscle by part",
  "Mỡ từng vùng": "Fat by part",
  "Kiểm tra lại ngày giờ đo.": "Check the date and time.",
  "Cần số này.": "This number is needed.",
  "Kiểm tra lại số này.": "Check this number.",
  "Điền đủ cả 5 vùng, hoặc để trống cả nhóm.":
    "Fill in all 5 parts, or leave the whole group blank.",
  "Các lần đo trước trên tờ này": "Older scans on this sheet",
  "Lưu cả {n} lần đo trước": "Also save this older scan|Also save these {n} older scans",
  Lưu: "Save",
  "Lưu lần đo": "Save scan",
  "Kiểm tra lại các ô có ghi chú.": "Check the fields with a note.",
  "Forge đã có lần đo lúc {when}. Nếu đây là lần đo khác, sửa lại ngày giờ.":
    "Forge already has a scan from {when}. If this is a different one, fix the date and time.",
  "Forge đã có lần đo lúc {when}, nhưng chỉ có cân nặng, cơ xương và tỉ lệ mỡ.":
    "Forge already has a scan from {when}, but with only weight, skeletal muscle and body fat.",
  "Thay lần đo cũ bằng tờ này": "Replace the old scan with this sheet",
  "Đã lưu lần đo này, nhưng chưa lưu được các lần đo trước.":
    "This scan is saved, but the older ones aren't yet.",
  "Chưa lưu được lần đo.": "Couldn't save the scan.",
};
