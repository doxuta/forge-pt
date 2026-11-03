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
} satisfies Record<string, string>;
