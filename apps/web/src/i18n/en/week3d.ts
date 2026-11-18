/**
 * English lines for the 3D body's "Tuần này" layer and the standard's lower edge
 * (components/inbody/Body3D.tsx), keyed by the Vietnamese they replace (see lib/i18n.ts).
 */
export default {
  // The switch under the figure: the scan's view, or the week's training on the muscles.
  "Màu trên cơ": "What the muscles' colours show",
  "Lần đo": "The scan",
  // The week layer's legend and its name for VoiceOver.
  "Chưa tập": "Not trained yet",
  "Đã tập một phần": "Partly trained",
  "Đã tập đủ": "Fully trained",
  "Màu theo số hiệp đã tập trên số hiệp của cả tuần. Gân và xương để xám.":
    "Coloured by the sets done out of the week's sets. Tendons and bones stay grey.",
  "Cơ tô màu theo các buổi tập của tuần này": "Muscles coloured by this week's workouts",
  "đã tập {done} trên {total} hiệp": "{done} of {total} sets done",
  // A tape site under its standard: the faint band round its own ring.
  "Vòng mờ: mép dưới của chuẩn.": "Faint ring: the standard's lower edge.",
} as const;
