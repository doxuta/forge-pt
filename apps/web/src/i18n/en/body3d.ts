/**
 * English lines for the 3D body of an InBody scan (components/inbody/Body3D.tsx), keyed by the
 * Vietnamese they replace (see lib/i18n.ts).
 */
export default {
  // Segments, named from the person's side: front on, their left is on the screen's right.
  "Tay phải": "Right arm",
  "Tay trái": "Left arm",
  Thân: "Trunk",
  "Chân phải": "Right leg",
  "Chân trái": "Left leg",
  // The sheet's bands inside the figure's name for VoiceOver. The name itself ("Cơ từng vùng",
  // "Mỡ từng vùng") is the InBody screen's own, in inbody.ts.
  "dưới chuẩn": "below normal",
  chuẩn: "normal",
  "trên chuẩn": "above normal",
  // The legend under the figure, and each label's band.
  "Dưới chuẩn": "Below normal",
  Chuẩn: "Normal",
  "Trên chuẩn": "Above normal",
  "Chuẩn là {low}–{high}% mức chuẩn của máy.": "Normal is {low}–{high}% of the device's standard.",
  "Chuẩn là {low}–{high}% lượng mỡ bình thường.": "Normal is {low}–{high}% of the usual fat.",
  "Lần đo này không có số từng vùng.": "This scan has no readings by part.",
  // The anatomical model: loading, how to move it, what a tap shows, and its credit.
  "Đang tải mô hình…": "Loading the model…",
  "Đang tải mô hình… {percent}%": "Loading the model… {percent}%",
  "Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một cơ hay một vòng đo để xem.":
    "Drag to turn, pinch to zoom. Tap a muscle or a tape ring to see it.",
  "Nhóm {group}": "Group: {group}",
  Gân: "Tendon",
  "Cân cơ": "Aponeurosis",
  Xương: "Bone",
  "Số đo của bạn": "Your tape measurement",
  "Chưa đo, ước từ InBody": "Not measured: estimated from InBody",
  "Chưa đo, theo cơ thể chuẩn": "Not measured: a standard body's",
  "Trên mô hình: {cm}": "On the model: {cm}",
  "Mô hình {cm}": "Model {cm}",
  "Thả lỏng, to bằng lúc gồng": "Relaxed, sized as flexed",
  "Tay mô hình thả lỏng, to bằng số đo khi gồng":
    "The model's arm hangs relaxed, sized to your flexed tape",
  // The pose control: a view of the same fitted body.
  "Tư thế": "Pose",
  Đứng: "Standing",
  "Gồng tay": "Double biceps",
  "Mở xô": "Lat spread",
  "Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một cơ để xem.":
    "Drag to turn, pinch to zoom. Tap a muscle to see it.",
  "Vòng đo chỉ hiện khi đứng.": "Tape rings show only when standing.",
  "Vòng đo và lớp mỡ chỉ hiện khi đứng.": "Tape rings and the fat layer show only when standing.",
  // The row of the 10 tape sites under the figure (each name is the Số đo page's own).
  "Vòng đo": "Tape sites",
  // The credit; "CC BY 4.0" beside it links the licence.
  "Mô hình giải phẫu “Male Full Body Ecorche” của Diego Luján García (diegoluga), đã chỉnh sửa":
    "Anatomy model “Male Full Body Ecorche” by Diego Luján García (diegoluga), modified",
  // The skeleton view: the bones the sculpt lacks come from Z-Anatomy; "CC BY-SA 4.0" links its licence.
  Sụn: "Cartilage",
  "Bộ xương của mô hình: cơ mờ đi, xương và sụn hiện rõ.":
    "The model's skeleton: the muscles fade, bones and cartilage show.",
  "Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một xương để xem tên.":
    "Drag to turn, pinch to zoom. Tap a bone to see its name.",
  "Xương và cơ sâu bổ sung từ Z-Anatomy, đã chỉnh sửa":
    "Added bones and deep muscles from Z-Anatomy, modified",
  // Under the body: a tapped muscle's group this week, and the way to its lifts.
  "Bài tập cho {group}": "Lifts for {group}",
  // The deep view: the muscles under the sculpt's, with the bones.
  "Cơ sâu": "Deep muscles",
  "Lớp cơ sâu của mô hình: cơ nông mờ đi, cơ sâu và xương hiện rõ.":
    "The model's deep muscles: the surface ones fade, deep muscles and bones show.",
  "Kéo để xoay, chụm hai ngón để phóng to. Chạm vào một cơ hay một xương để xem tên.":
    "Drag to turn, pinch to zoom. Tap a muscle or a bone to see its name.",
} satisfies Record<string, string>;
