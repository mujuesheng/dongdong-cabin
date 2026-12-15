/**
 * Auto-maintained Zero-404 Manifest for True 8-Frame Interactive Action Strips!
 *
 * Managed automatically by `scripts/ingest_8f_actions.py`.
 * Keys follow `<species>_<outfit>_<action8f>` (e.g. `dongdong_hoodie_drink_tea`),
 * mapping cleanly to `./sprites/nb3/actions_8f/<key>.png` (`2048×256` native 8×256px strip).
 *
 * Any species/outfit/action NOT listed here automatically falls back to the classic
 * single-frame `*_actions.png` pose with ZERO 404 network requests!
 */

export type Nb3Action8fName =
  | 'sit_idle'
  | 'drink_tea'
  | 'crouch_pet'
  | 'wave_greet'
  | 'interact_use'
  | 'cheer_joy'
  | 'dance_loop'
  | 'sleep_breathe';

export const ACTIONS_8F_VER = '202612160115';

export const READY_8F_ACTIONS: ReadonlySet<string> = new Set<string>([
  // AUTO-8F-START
  'cuicuisha_hoodie_cheer_joy',
  'cuicuisha_hoodie_crouch_pet',
  'cuicuisha_hoodie_dance_loop',
  'cuicuisha_hoodie_drink_tea',
  'cuicuisha_hoodie_interact_use',
  'cuicuisha_hoodie_sit_idle',
  'cuicuisha_hoodie_sleep_breathe',
  'cuicuisha_hoodie_wave_greet',
  'dongdong_cloak_cheer_joy',
  'dongdong_cloak_crouch_pet',
  'dongdong_cloak_dance_loop',
  'dongdong_cloak_drink_tea',
  'dongdong_cloak_interact_use',
  'dongdong_cloak_sit_idle',
  'dongdong_cloak_sleep_breathe',
  'dongdong_cloak_wave_greet',
  'dongdong_cyber_cheer_joy',
  'dongdong_cyber_crouch_pet',
  'dongdong_cyber_dance_loop',
  'dongdong_cyber_drink_tea',
  'dongdong_cyber_interact_use',
  'dongdong_cyber_sit_idle',
  'dongdong_cyber_sleep_breathe',
  'dongdong_cyber_wave_greet',
  'dongdong_hoodie_cheer_joy',
  'dongdong_hoodie_crouch_pet',
  'dongdong_hoodie_dance_loop',
  'dongdong_hoodie_drink_tea',
  'dongdong_hoodie_interact_use',
  'dongdong_hoodie_sit_idle',
  'dongdong_hoodie_sleep_breathe',
  'dongdong_hoodie_wave_greet',
  'dongdong_none_cheer_joy',
  'dongdong_none_crouch_pet',
  'dongdong_none_dance_loop',
  'dongdong_none_drink_tea',
  'dongdong_none_interact_use',
  'dongdong_none_sit_idle',
  'dongdong_none_sleep_breathe',
  'dongdong_none_wave_greet',
  'dongdong_overalls_cheer_joy',
  'dongdong_overalls_crouch_pet',
  'dongdong_overalls_dance_loop',
  'dongdong_overalls_drink_tea',
  'dongdong_overalls_interact_use',
  'dongdong_overalls_sit_idle',
  'dongdong_overalls_sleep_breathe',
  'dongdong_overalls_wave_greet',
  'dongdong_plaid_cheer_joy',
  'dongdong_plaid_crouch_pet',
  'dongdong_plaid_dance_loop',
  'dongdong_plaid_drink_tea',
  'dongdong_plaid_interact_use',
  'dongdong_plaid_sit_idle',
  'dongdong_plaid_sleep_breathe',
  'dongdong_plaid_wave_greet',
  'dongdong_sweater_cheer_joy',
  'dongdong_sweater_crouch_pet',
  'dongdong_sweater_dance_loop',
  'dongdong_sweater_drink_tea',
  'dongdong_sweater_interact_use',
  'dongdong_sweater_sit_idle',
  'dongdong_sweater_sleep_breathe',
  'dongdong_sweater_wave_greet',
  'lingxun_hoodie_cheer_joy',
  'lingxun_hoodie_crouch_pet',
  'lingxun_hoodie_dance_loop',
  'lingxun_hoodie_drink_tea',
  'lingxun_hoodie_interact_use',
  'lingxun_hoodie_sit_idle',
  'lingxun_hoodie_sleep_breathe',
  'lingxun_hoodie_wave_greet',
  'mingsu_hoodie_cheer_joy',
  'mingsu_hoodie_crouch_pet',
  'mingsu_hoodie_dance_loop',
  'mingsu_hoodie_drink_tea',
  'mingsu_hoodie_interact_use',
  'mingsu_hoodie_sit_idle',
  'mingsu_hoodie_sleep_breathe',
  'mingsu_hoodie_wave_greet',
  'ramian_overalls_cheer_joy',
  'ramian_overalls_crouch_pet',
  'ramian_overalls_dance_loop',
  'ramian_overalls_drink_tea',
  'ramian_overalls_interact_use',
  'ramian_overalls_sit_idle',
  'ramian_overalls_sleep_breathe',
  'ramian_overalls_wave_greet',
  'rf_cui_cloak_cheer_joy',
  'rf_cui_cloak_crouch_pet',
  'rf_cui_cloak_dance_loop',
  'rf_cui_cloak_drink_tea',
  'rf_cui_cloak_interact_use',
  'rf_cui_cloak_sit_idle',
  'rf_cui_cloak_sleep_breathe',
  'rf_cui_cloak_wave_greet',
  'xiaoyu_hoodie_cheer_joy',
  'xiaoyu_hoodie_crouch_pet',
  'xiaoyu_hoodie_dance_loop',
  'xiaoyu_hoodie_drink_tea',
  'xiaoyu_hoodie_interact_use',
  'xiaoyu_hoodie_sit_idle',
  'xiaoyu_hoodie_sleep_breathe',
  'xiaoyu_hoodie_wave_greet',
  // AUTO-8F-END
]);
