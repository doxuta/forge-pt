-- Spec §4.8: whoever has every one of the 23 equipment ids that existed before E2 (a full gym) also
-- gets medicine_ball, jump_rope and ab_wheel. mini_hurdle and decline_bench stay unticked.
-- Counting only the old 23 keeps a re-run a no-op; ON CONFLICT skips rows already there.
INSERT INTO "user_equipment" ("user_id", "equipment_id")
SELECT "full_gym"."user_id", "added"."id"
FROM (
  SELECT "user_id" FROM "user_equipment"
  WHERE "equipment_id" IN (
    'barbell', 'squat_rack', 'bench', 'incline_bench', 'dumbbells', 'cable', 'lat_pulldown',
    'seated_row', 'leg_press', 'leg_extension', 'leg_curl', 'smith', 'pullup_bar', 'dip_bars',
    'chest_press', 'shoulder_press', 'pec_deck', 'hack_squat', 'calf_machine', 'ez_bar',
    'kettlebell', 'plyo_box', 'bodyweight'
  )
  GROUP BY "user_id"
  HAVING count(DISTINCT "equipment_id") = 23
) AS "full_gym"
CROSS JOIN (VALUES ('medicine_ball'), ('jump_rope'), ('ab_wheel')) AS "added" ("id")
ON CONFLICT DO NOTHING;
