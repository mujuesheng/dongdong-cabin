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

export const ACTIONS_8F_VER = '202612152237';

export const READY_8F_ACTIONS: ReadonlySet<string> = new Set<string>([
  // AUTO-8F-START
  'dongdong_hoodie_cheer_joy',
  'dongdong_hoodie_crouch_pet',
  'dongdong_hoodie_dance_loop',
  'dongdong_hoodie_drink_tea',
  'dongdong_hoodie_interact_use',
  'dongdong_hoodie_sit_idle',
  'dongdong_hoodie_sleep_breathe',
  'dongdong_hoodie_wave_greet',
  // AUTO-8F-END
]);
