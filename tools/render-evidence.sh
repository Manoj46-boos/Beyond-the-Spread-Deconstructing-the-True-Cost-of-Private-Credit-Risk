#!/bin/bash
# render-evidence.sh — renders BEFORE/AFTER batches. Usage: render-evidence.sh BEFORE|AFTER
set -e
cd /home/z/my-project/work/repo
MODE=$1
OUT=/home/z/my-project/work/evidence-impl
mkdir -p "$OUT"
rm -f harness-frames/*.png

# id:scene:ms triplets — one line per check
ITEMS=(
"F01a_fist_ticket:247146"
"F01b_point_chips:158504"
"F01c_brace_c2host:113473"
"F01d_brace_c4host:479822"
"F01e_brace_c11host:1534841"
"F01f_grip_endscreen:1647759"
"F01g_grip_letter:4000"
"F02_stamp:58462"
"F03a_open_400ms:340156"
"F03b_open_1000ms:340756"
"F04a_check_one:1452561"
"F04b_check_three:1484962"
"F05a_wall_build:1030000"
"F05b_wall_sample:1042000"
"F05c_leverage_headline:787679"
"F05d_leverage_adjusted:801201"
"F06a_stmt_c1not:27584"
"F06b_stmt_c2tension:148744"
"F06c_stmt_c3scorecard:536893"
"F06d_stmt_c5break2:687002"
"F06e_stmt_c9balance:1281669"
"F06f_stmt_c10question:1436034"
"F07a_clock_build:708112"
"F07b_waterfall_build:578403"
"F07c_vl_gate:1204108"
"F07d_vl_stats:1228142"
"F07e_chain_b7:89839"
"F08a_contrast_indexes:523883"
"F08b_contrast_fraud:899555"
"F09a_grammar_c1:345756"
"F09b_grammar_c4:523883"
"F09c_grammar_c8:1106040"
"F11a_cap_stamp:60000"
"F11b_cap_scope:158504"
"F11c_cap_matter:1392936"
"F12_end:1647759"
"F13_dist_sub:20078"
"F14a_vl_stats:1228142"
"F14b_vl_fair:1174171"
"F15_columns:1354451"
"F16_comment:1632972"
"F17_coins:850000"
"F18a_grid_defaults:436312"
"F18b_grid_count:450115"
"F18c_grid_recovery:465425"
"F19a_fraud_first:901555"
"F19b_fraud_tricolor:930910"
"F20_covlite:755316"
"F21_clock_ghost:708112"
"F22_watermark:930910"
)
ARGS=()
for it in "${ITEMS[@]}"; do
  ms="${it##*:}"
  ARGS+=(--at "$(printf '%d:%02d.%03d' $((ms/60000)) $(((ms%60000)/1000)) $((ms%1000)))")
done
node tools/preview.mjs "${ARGS[@]}" 2>&1 | tail -2
cd harness-frames
for it in "${ITEMS[@]}"; do
  name="${it%%:*}"; ms="${it##*:}"
  f="at$(printf '%08d' "$ms").png"
  if [ -f "$f" ]; then mv "$f" "$OUT/${MODE}_${name}.png"; fi
done
ls "$OUT" | grep -c "$MODE" || true
