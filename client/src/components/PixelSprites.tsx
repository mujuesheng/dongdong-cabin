import type { CharacterConfig, PetConfig } from '../lib/character';

interface PixelCharacterProps {
  config: CharacterConfig;
  facing?: 'left' | 'right';
  moving?: boolean;
  sleepingHeadOnly?: boolean;
}

const OUTLINE = '#2c1810';

/**
 * Super-cute Chibi (Q版大头萌系) 24x28 pixel character sprite with crisp dark warm outlines,
 * big sparkling anime-chibi eyes with white catchlights, rosy cheeks, rounded hair/furry ears,
 * fluffy animated tails, and shaded Stardew/Animal-Crossing style outfits!
 * Feet anchored around x=12, y=26.
 */
export function PixelCharacterSvg({
  config,
  facing = 'right',
  moving = false,
  sleepingHeadOnly = false,
}: PixelCharacterProps) {
  const isFurry = config.species !== 'human';
  const faceFill = isFurry ? config.hairColor : config.skinColor;
  const flipTransform = facing === 'left' ? 'translate(24, 0) scale(-1, 1)' : undefined;

  // Sleeping chibi head tucked into bed pillow
  if (sleepingHeadOnly) {
    if (config.mode === 'imageSprite' && config.customSpriteDataUrl) {
      return (
        <image
          href={config.customSpriteDataUrl}
          x="-1"
          y="-2"
          width="14"
          height="14"
          style={{ imageRendering: 'pixelated' }}
        />
      );
    }
    return (
      <g transform="scale(0.85)">
        {/* Cute ears if furry */}
        {config.species === 'fox' || config.species === 'cat' || config.species === 'wolf' ? (
          <>
            <rect x="2" y="-1" width="3" height="3" fill={OUTLINE} />
            <rect x="3" y="0" width="2" height="2" fill={config.hairColor} />
            <rect x="11" y="-1" width="3" height="3" fill={OUTLINE} />
            <rect x="11" y="0" width="2" height="2" fill={config.hairColor} />
          </>
        ) : config.species === 'bunny' ? (
          <>
            <rect x="3" y="-4" width="3" height="6" fill={OUTLINE} />
            <rect x="4" y="-3" width="1" height="4" fill={config.hairColor} />
            <rect x="10" y="-4" width="3" height="6" fill={OUTLINE} />
            <rect x="11" y="-3" width="1" height="4" fill={config.hairColor} />
          </>
        ) : null}
        {/* Round outlined head */}
        <rect x="2" y="1" width="12" height="10" fill={OUTLINE} />
        <rect x="1" y="2" width="14" height="8" fill={OUTLINE} />
        <rect x="2" y="2" width="12" height="8" fill={faceFill} />
        {!isFurry && (
          <>
            <rect x="2" y="1" width="12" height="4" fill={config.hairColor} />
            <rect x="3" y="2" width="3" height="1" fill="#ffffff" opacity="0.3" />
          </>
        )}
        {/* Closed happy U eyes + blush */}
        <rect x="4" y="6" width="2" height="1" fill={OUTLINE} />
        <rect x="10" y="6" width="2" height="1" fill={OUTLINE} />
        <rect x="3" y="7" width="2" height="1" fill="#fb7185" opacity="0.7" />
        <rect x="11" y="7" width="2" height="1" fill="#fb7185" opacity="0.7" />
      </g>
    );
  }

  // Uploaded Image Direct Pixel-Sprite Mode
  if (config.mode === 'imageSprite' && config.customSpriteDataUrl) {
    return (
      <g>
        <rect x="5" y="25" width="14" height="3" fill="rgba(0,0,0,0.28)" />
        <g className={moving ? 'anim-walk' : ''} transform={flipTransform}>
          <image
            href={config.customSpriteDataUrl}
            x="2"
            y="2"
            width="20"
            height="24"
            style={{ imageRendering: 'pixelated' }}
          />
        </g>
      </g>
    );
  }

  return (
    <g>
      {/* Soft rounded pixel shadow */}
      <rect x="6" y="25" width="12" height="3" fill="rgba(0,0,0,0.24)" />
      <rect x="7" y="24" width="10" height="4" fill="rgba(0,0,0,0.12)" />

      <g transform={flipTransform}>
        <g className={moving ? 'anim-walk' : ''}>
          {/* ========== FLUFFY ANIMATED FURRY TAIL (behind body, on left side when facing right) ========== */}
          {isFurry && (
            <g transform="translate(1, 16)" className="anim-cat-tail">
              {config.species === 'fox' && (
                <>
                  <rect x="0" y="1" width="6" height="5" fill={OUTLINE} />
                  <rect x="-1" y="2" width="6" height="3" fill={OUTLINE} />
                  <rect x="1" y="2" width="4" height="3" fill={config.hairColor} />
                  <rect x="0" y="2" width="2" height="2" fill={config.skinColor} />
                </>
              )}
              {config.species === 'cat' && (
                <>
                  <rect x="0" y="2" width="5" height="3" fill={OUTLINE} />
                  <rect x="-1" y="-1" width="3" height="4" fill={OUTLINE} />
                  <rect x="1" y="3" width="4" height="1" fill={config.hairColor} />
                  <rect x="0" y="0" width="1" height="3" fill={config.hairColor} />
                </>
              )}
              {config.species === 'bunny' && (
                <>
                  <rect x="2" y="2" width="4" height="4" fill={OUTLINE} />
                  <rect x="3" y="3" width="2" height="2" fill={config.skinColor} />
                </>
              )}
              {config.species === 'wolf' && (
                <>
                  <rect x="0" y="1" width="6" height="5" fill={OUTLINE} />
                  <rect x="1" y="2" width="4" height="3" fill={config.hairColor} />
                  <rect x="1" y="2" width="2" height="1" fill={config.skinColor} />
                </>
              )}
              {config.species === 'bear' && (
                <>
                  <rect x="3" y="3" width="3" height="3" fill={OUTLINE} />
                  <rect x="4" y="4" width="1" height="1" fill={config.hairColor} />
                </>
              )}
            </g>
          )}

          {/* ========== CUTE CHIBI BODY & OUTFIT (Outlined!) ========== */}
          {/* Magic Cloak Back Flow */}
          {config.outfitStyle === 'cloak' && (
            <>
              <rect x="5" y="16" width="14" height="8" fill={OUTLINE} />
              <rect x="6" y="17" width="12" height="6" fill={config.outfitColor} />
            </>
          )}

          {/* Cute tiny boots & legs */}
          <rect x="7" y="22" width="4" height="4" fill={OUTLINE} />
          <rect x="13" y="22" width="4" height="4" fill={OUTLINE} />
          <rect x="8" y="23" width="2" height="2" fill="#6b3e26" />
          <rect x="14" y="23" width="2" height="2" fill="#6b3e26" />

          {/* Pants / Skirt base */}
          <rect x="7" y="20" width="10" height="4" fill={OUTLINE} />
          <rect x="8" y="21" width="8" height="2" fill={config.pantsColor} />
          <rect x="11" y="22" width="2" height="1" fill={OUTLINE} />

          {/* Torso outline & fill */}
          <rect x="6" y="15" width="12" height="7" fill={OUTLINE} />
          <rect x="5" y="16" width="14" height="5" fill={OUTLINE} />
          <rect x="7" y="16" width="10" height="5" fill={config.outfitColor} />
          {/* Little chibi sleeves & hands */}
          <rect x="6" y="17" width="1" height="3" fill={config.outfitColor} />
          <rect x="17" y="17" width="1" height="3" fill={config.outfitColor} />
          <rect x="6" y="19" width="1" height="1" fill={faceFill} />
          <rect x="17" y="19" width="1" height="1" fill={faceFill} />

          {/* Outfit style details */}
          {config.outfitStyle === 'hoodie' && (
            <>
              <rect x="9" y="18" width="6" height="2" fill="rgba(255,255,255,0.28)" />
              <rect x="10" y="16" width="1" height="2" fill="#ffffff" />
              <rect x="13" y="16" width="1" height="2" fill="#ffffff" />
            </>
          )}
          {config.outfitStyle === 'overalls' && (
            <>
              <rect x="8" y="16" width="2" height="5" fill={config.pantsColor} />
              <rect x="14" y="16" width="2" height="5" fill={config.pantsColor} />
              <rect x="8" y="18" width="8" height="3" fill={config.pantsColor} />
              <rect x="9" y="18" width="1" height="1" fill="#fde047" />
              <rect x="14" y="18" width="1" height="1" fill="#fde047" />
            </>
          )}
          {config.outfitStyle === 'cloak' && (
            <>
              <rect x="8" y="16" width="8" height="2" fill="#fde047" />
              <rect x="11" y="16" width="2" height="2" fill="#f43f5e" />
            </>
          )}
          {config.outfitStyle === 'plaid' && (
            <>
              <rect x="9" y="16" width="1" height="5" fill="rgba(0,0,0,0.22)" />
              <rect x="14" y="16" width="1" height="5" fill="rgba(0,0,0,0.22)" />
              <rect x="7" y="18" width="10" height="1" fill="rgba(255,255,255,0.32)" />
            </>
          )}
          {config.outfitStyle === 'sweater' && (
            <>
              <rect x="9" y="16" width="6" height="2" fill="#ffffff" />
              <rect x="11" y="17" width="2" height="2" fill="#e11d48" />
            </>
          )}
          {config.outfitStyle === 'cyber' && (
            <>
              <rect x="8" y="16" width="8" height="4" fill="#1e293b" />
              <rect x="11" y="17" width="2" height="2" fill="#38bdf8" className="anim-twinkle" />
            </>
          )}

          {/* ========== ADORABLE BIG CHIBI HEAD (Rounded 14x12 with Dark Outline!) ========== */}
          {/* Furry Ears (drawn with crisp outlines!) */}
          {config.species === 'fox' && (
            <>
              <rect x="4" y="-1" width="5" height="6" fill={OUTLINE} />
              <rect x="5" y="0" width="3" height="4" fill={config.hairColor} />
              <rect x="6" y="1" width="2" height="3" fill={config.skinColor} />
              <rect x="15" y="-1" width="5" height="6" fill={OUTLINE} />
              <rect x="16" y="0" width="3" height="4" fill={config.hairColor} />
              <rect x="16" y="1" width="2" height="3" fill={config.skinColor} />
            </>
          )}
          {config.species === 'cat' && (
            <>
              <rect x="5" y="0" width="4" height="5" fill={OUTLINE} />
              <rect x="6" y="1" width="2" height="3" fill={config.hairColor} />
              <rect x="6" y="2" width="1" height="2" fill="#fda4af" />
              <rect x="15" y="0" width="4" height="5" fill={OUTLINE} />
              <rect x="16" y="1" width="2" height="3" fill={config.hairColor} />
              <rect x="17" y="2" width="1" height="2" fill="#fda4af" />
            </>
          )}
          {config.species === 'bunny' && (
            <>
              <rect x="6" y="-4" width="4" height="9" fill={OUTLINE} />
              <rect x="7" y="-3" width="2" height="7" fill={config.hairColor} />
              <rect x="7" y="-1" width="1" height="4" fill="#fbcfe8" />
              <rect x="14" y="-4" width="4" height="9" fill={OUTLINE} />
              <rect x="15" y="-3" width="2" height="7" fill={config.hairColor} />
              <rect x="16" y="-1" width="1" height="4" fill="#fbcfe8" />
            </>
          )}
          {config.species === 'wolf' && (
            <>
              <rect x="4" y="-1" width="5" height="6" fill={OUTLINE} />
              <rect x="5" y="0" width="3" height="4" fill={config.hairColor} />
              <rect x="6" y="2" width="2" height="2" fill={config.skinColor} />
              <rect x="15" y="-1" width="5" height="6" fill={OUTLINE} />
              <rect x="16" y="0" width="3" height="4" fill={config.hairColor} />
              <rect x="16" y="2" width="2" height="2" fill={config.skinColor} />
            </>
          )}
          {config.species === 'bear' && (
            <>
              <rect x="4" y="0" width="5" height="5" fill={OUTLINE} />
              <rect x="5" y="1" width="3" height="3" fill={config.hairColor} />
              <rect x="6" y="2" width="1" height="1" fill={config.skinColor} />
              <rect x="15" y="0" width="5" height="5" fill={OUTLINE} />
              <rect x="16" y="1" width="3" height="3" fill={config.hairColor} />
              <rect x="17" y="2" width="1" height="1" fill={config.skinColor} />
            </>
          )}

          {/* Main Rounded Head Silhouette */}
          <rect x="6" y="3" width="12" height="13" fill={OUTLINE} />
          <rect x="4" y="5" width="16" height="9" fill={OUTLINE} />
          <rect x="5" y="4" width="14" height="11" fill={OUTLINE} />
          {/* Inner face fill */}
          <rect x="6" y="4" width="12" height="11" fill={faceFill} />
          <rect x="5" y="6" width="14" height="7" fill={faceFill} />

          {/* Furry fluffy cheek tufts & cute snout */}
          {isFurry && (
            <>
              <rect x="7" y="12" width="10" height="3" fill={config.skinColor} />
              <rect x="11" y="12" width="2" height="1" fill={OUTLINE} />
              <rect x="8" y="5" width="3" height="1" fill="#ffffff" opacity="0.28" />
            </>
          )}

          {/* Cute Human Hair Styles with highlight shine! */}
          {!isFurry && (
            <>
              {/* Hair outline cap */}
              <rect x="6" y="2" width="12" height="3" fill={OUTLINE} />
              <rect x="4" y="4" width="16" height="4" fill={OUTLINE} />
              {/* Hair fill */}
              <rect x="6" y="3" width="12" height="5" fill={config.hairColor} />
              <rect x="5" y="5" width="14" height="3" fill={config.hairColor} />
              {/* Side bangs */}
              <rect x="5" y="7" width="2" height="5" fill={config.hairColor} />
              <rect x="17" y="7" width="2" height="5" fill={config.hairColor} />
              {/* Cute forehead bang notch */}
              <rect x="10" y="7" width="3" height="2" fill={config.skinColor} />
              {/* Glossy hair highlight */}
              <rect x="8" y="4" width="4" height="1" fill="#ffffff" opacity="0.35" />
              <rect x="14" y="4" width="2" height="1" fill="#ffffff" opacity="0.25" />

              {config.hairStyle === 'ahoge' && (
                <>
                  <rect x="11" y="0" width="3" height="3" fill={OUTLINE} />
                  <rect x="12" y="1" width="1" height="2" fill={config.hairColor} />
                </>
              )}
              {config.hairStyle === 'twintails' && (
                <>
                  <rect x="2" y="7" width="3" height="8" fill={OUTLINE} />
                  <rect x="3" y="8" width="1" height="6" fill={config.hairColor} />
                  <rect x="19" y="7" width="3" height="8" fill={OUTLINE} />
                  <rect x="20" y="8" width="1" height="6" fill={config.hairColor} />
                </>
              )}
              {config.hairStyle === 'curly' && (
                <>
                  <rect x="3" y="5" width="3" height="7" fill={OUTLINE} />
                  <rect x="4" y="6" width="2" height="5" fill={config.hairColor} />
                  <rect x="18" y="5" width="3" height="7" fill={OUTLINE} />
                  <rect x="18" y="6" width="2" height="5" fill={config.hairColor} />
                </>
              )}
              {config.hairStyle === 'bob' && (
                <>
                  <rect x="4" y="9" width="3" height="5" fill={OUTLINE} />
                  <rect x="5" y="9" width="2" height="4" fill={config.hairColor} />
                  <rect x="17" y="9" width="3" height="5" fill={OUTLINE} />
                  <rect x="17" y="9" width="2" height="4" fill={config.hairColor} />
                </>
              )}
            </>
          )}

          {/* ========== BIG SPARKLING CHIBI EYES & ROSY BLUSH ========== */}
          {/* Left Eye (2x3 with bright white glint!) */}
          <rect x="8" y="9" width="2" height="3" fill="#1e1b2e" />
          <rect x="8" y="9" width="1" height="1" fill="#ffffff" />
          {/* Right Eye (2x3 with bright white glint!) */}
          <rect x="15" y="9" width="2" height="3" fill="#1e1b2e" />
          <rect x="15" y="9" width="1" height="1" fill="#ffffff" />
          {/* Cute rosy pink cheeks */}
          <rect x="6" y="12" width="2" height="1" fill="#fb7185" opacity="0.72" />
          <rect x="17" y="12" width="2" height="1" fill="#fb7185" opacity="0.72" />
          {/* Tiny sweet smile (human) */}
          {!isFurry && <rect x="12" y="13" width="2" height="1" fill="#be6b5e" />}

          {/* ========== ACCESSORIES ========== */}
          {config.accessory === 'glasses' && (
            <>
              <rect x="7" y="9" width="4" height="3" fill="none" stroke="#1e293b" strokeWidth="0.9" />
              <rect x="14" y="9" width="4" height="3" fill="none" stroke="#1e293b" strokeWidth="0.9" />
              <rect x="11" y="10" width="3" height="1" fill="#1e293b" />
            </>
          )}
          {config.accessory === 'crown' && (
            <>
              <rect x="8" y="-1" width="8" height="4" fill={OUTLINE} />
              <rect x="9" y="0" width="6" height="2" fill="#facc15" />
              <rect x="9" y="-1" width="1" height="1" fill="#fde047" />
              <rect x="11" y="-2" width="2" height="2" fill="#fde047" />
              <rect x="14" y="-1" width="1" height="1" fill="#fde047" />
              <rect x="11" y="1" width="2" height="1" fill="#f43f5e" />
            </>
          )}
          {config.accessory === 'bow' && (
            <>
              <rect x="8" y="1" width="8" height="4" fill={OUTLINE} />
              <rect x="9" y="2" width="2" height="2" fill="#f43f5e" />
              <rect x="13" y="2" width="2" height="2" fill="#f43f5e" />
              <rect x="11" y="2" width="2" height="2" fill="#fda4af" />
            </>
          )}
          {config.accessory === 'headphones' && (
            <>
              <rect x="5" y="1" width="14" height="2" fill="#0284c7" />
              <rect x="3" y="6" width="3" height="5" fill={OUTLINE} />
              <rect x="4" y="7" width="1" height="3" fill="#38bdf8" />
              <rect x="18" y="6" width="3" height="5" fill={OUTLINE} />
              <rect x="19" y="7" width="1" height="3" fill="#38bdf8" />
            </>
          )}
          {config.accessory === 'wizardHat' && (
            <>
              <rect x="3" y="2" width="18" height="3" fill={OUTLINE} />
              <rect x="4" y="3" width="16" height="1" fill="#5b21b6" />
              <rect x="6" y="-2" width="12" height="5" fill={OUTLINE} />
              <rect x="7" y="-1" width="10" height="3" fill="#6d28d9" />
              <rect x="9" y="-5" width="6" height="4" fill={OUTLINE} />
              <rect x="10" y="-4" width="4" height="3" fill="#7c3aed" />
              <rect x="7" y="1" width="10" height="1" fill="#facc15" />
            </>
          )}
          {config.accessory === 'flower' && (
            <>
              <rect x="15" y="1" width="5" height="5" fill={OUTLINE} />
              <rect x="16" y="2" width="3" height="3" fill="#ffffff" />
              <rect x="17" y="3" width="1" height="1" fill="#facc15" />
            </>
          )}
        </g>
      </g>
    </g>
  );
}

interface PixelPetProps {
  config: PetConfig;
  facing?: 'left' | 'right';
  state?: 'idle' | 'walking' | 'sleeping' | 'happy';
}

/**
 * Super-cute Chibi Outlined Pixel Pet (24x22 box, default facing left).
 */
export function PixelPetSvg({ config, facing = 'left', state = 'idle' }: PixelPetProps) {
  const isWalking = state === 'walking';
  const isSleeping = state === 'sleeping';
  const isHappy = state === 'happy';

  return (
    <g>
      <rect x="4" y="17" width="16" height="3" fill="rgba(0,0,0,0.22)" />

      <g transform={facing === 'right' ? 'translate(24, 0) scale(-1, 1)' : undefined}>
        <g className={isWalking ? 'anim-walk' : ''}>
          {/* Animated Cute Tail */}
          <g className={isHappy ? 'anim-cat-tail-fast' : 'anim-cat-tail'}>
            {config.species === 'cat' && (
              <>
                <rect x="17" y="10" width="5" height="3" fill={OUTLINE} />
                <rect x="20" y="6" width="3" height="6" fill={OUTLINE} />
                <rect x="18" y="11" width="3" height="1" fill={config.furColor} />
                <rect x="21" y="7" width="1" height="4" fill={config.furColor} />
              </>
            )}
            {config.species === 'shiba' && (
              <>
                <rect x="17" y="8" width="5" height="5" fill={OUTLINE} />
                <rect x="18" y="9" width="3" height="3" fill={config.furColor} />
                <rect x="19" y="10" width="1" height="1" fill={config.accentColor} />
              </>
            )}
            {config.species === 'bunny' && (
              <>
                <rect x="17" y="11" width="4" height="4" fill={OUTLINE} />
                <rect x="18" y="12" width="2" height="2" fill={config.accentColor} />
              </>
            )}
            {config.species === 'fox' && (
              <>
                <rect x="17" y="9" width="6" height="5" fill={OUTLINE} />
                <rect x="18" y="10" width="4" height="3" fill={config.furColor} />
                <rect x="20" y="10" width="2" height="2" fill="#ffffff" />
              </>
            )}
            {config.species === 'duck' && (
              <>
                <rect x="17" y="11" width="4" height="3" fill={OUTLINE} />
                <rect x="18" y="12" width="2" height="1" fill={config.furColor} />
              </>
            )}
            {config.species === 'dragon' && (
              <>
                <rect x="17" y="11" width="6" height="3" fill={OUTLINE} />
                <rect x="18" y="12" width="4" height="1" fill={config.furColor} />
                <rect x="19" y="10" width="2" height="1" fill={config.accentColor} />
              </>
            )}
          </g>

          {/* Dragon Wings */}
          {config.species === 'dragon' && (
            <>
              <rect x="11" y="5" width="5" height="5" fill={OUTLINE} />
              <rect x="12" y="6" width="3" height="3" fill={config.accentColor} />
            </>
          )}

          {/* Chubby Outlined Body */}
          <rect x="7" y="9" width="12" height="9" fill={OUTLINE} />
          <rect x="8" y="10" width="10" height="7" fill={config.furColor} />
          <rect x="10" y="13" width="6" height="4" fill={config.accentColor} />
          {config.species === 'cat' && (
            <>
              <rect x="12" y="10" width="2" height="2" fill="rgba(0,0,0,0.22)" />
              <rect x="15" y="10" width="2" height="2" fill="rgba(0,0,0,0.22)" />
            </>
          )}

          {/* Cute Stubby Paws */}
          <rect x="7" y="16" width="4" height="3" fill={OUTLINE} />
          <rect x="8" y="17" width="2" height="1" fill={config.species === 'duck' ? '#f97316' : config.accentColor} />
          <rect x="14" y="16" width="4" height="3" fill={OUTLINE} />
          <rect x="15" y="17" width="2" height="1" fill={config.species === 'duck' ? '#f97316' : config.accentColor} />

          {/* Big Cute Chibi Head */}
          <rect x="2" y="3" width="11" height="10" fill={OUTLINE} />
          <rect x="1" y="5" width="13" height="6" fill={OUTLINE} />
          <rect x="3" y="4" width="9" height="8" fill={config.furColor} />
          <rect x="2" y="5" width="11" height="6" fill={config.furColor} />

          {/* Species Ears & Snout */}
          {config.species === 'cat' && (
            <>
              <rect x="2" y="0" width="4" height="4" fill={OUTLINE} />
              <rect x="3" y="1" width="2" height="2" fill={config.furColor} />
              <rect x="9" y="0" width="4" height="4" fill={OUTLINE} />
              <rect x="10" y="1" width="2" height="2" fill={config.furColor} />
              <rect x="6" y="9" width="2" height="1" fill="#fb7185" />
            </>
          )}
          {config.species === 'shiba' && (
            <>
              <rect x="2" y="0" width="4" height="4" fill={OUTLINE} />
              <rect x="3" y="1" width="2" height="2" fill={config.furColor} />
              <rect x="9" y="0" width="4" height="4" fill={OUTLINE} />
              <rect x="10" y="1" width="2" height="2" fill={config.furColor} />
              <rect x="3" y="9" width="8" height="3" fill={config.accentColor} />
              <rect x="6" y="9" width="2" height="1" fill={OUTLINE} />
            </>
          )}
          {config.species === 'bunny' && (
            <>
              <rect x="3" y="-3" width="3" height="7" fill={OUTLINE} />
              <rect x="4" y="-2" width="1" height="5" fill={config.furColor} />
              <rect x="9" y="-3" width="3" height="7" fill={OUTLINE} />
              <rect x="10" y="-2" width="1" height="5" fill={config.furColor} />
              <rect x="6" y="9" width="2" height="1" fill="#fb7185" />
            </>
          )}
          {config.species === 'fox' && (
            <>
              <rect x="2" y="-1" width="4" height="5" fill={OUTLINE} />
              <rect x="3" y="0" width="2" height="3" fill={config.furColor} />
              <rect x="9" y="-1" width="4" height="5" fill={OUTLINE} />
              <rect x="10" y="0" width="2" height="3" fill={config.furColor} />
              <rect x="3" y="9" width="8" height="3" fill="#ffffff" />
              <rect x="6" y="9" width="2" height="1" fill={OUTLINE} />
            </>
          )}
          {config.species === 'duck' && (
            <>
              <rect x="-1" y="8" width="4" height="3" fill={OUTLINE} />
              <rect x="0" y="9" width="3" height="1" fill="#f97316" />
              <rect x="6" y="1" width="3" height="3" fill={OUTLINE} />
              <rect x="7" y="2" width="1" height="1" fill={config.furColor} />
            </>
          )}
          {config.species === 'dragon' && (
            <>
              <rect x="3" y="0" width="3" height="4" fill={OUTLINE} />
              <rect x="4" y="1" width="1" height="2" fill={config.accentColor} />
              <rect x="9" y="0" width="3" height="4" fill={OUTLINE} />
              <rect x="10" y="1" width="1" height="2" fill={config.accentColor} />
              <rect x="3" y="9" width="6" height="3" fill={config.accentColor} />
            </>
          )}

          {/* Big Sparkling Pet Eyes & Blush */}
          {isSleeping ? (
            <>
              <rect x="4" y="7" width="2" height="1" fill={OUTLINE} />
              <rect x="9" y="7" width="2" height="1" fill={OUTLINE} />
            </>
          ) : (
            <>
              <rect x="4" y="6" width="2" height="2" fill="#18181b" />
              <rect x="4" y="6" width="1" height="1" fill="#ffffff" />
              <rect x="9" y="6" width="2" height="2" fill="#18181b" />
              <rect x="9" y="6" width="1" height="1" fill="#ffffff" />
            </>
          )}
          <rect x="2" y="9" width="2" height="1" fill="#fb7185" opacity="0.65" />
          <rect x="11" y="9" width="2" height="1" fill="#fb7185" opacity="0.65" />

          {/* Pet Outfits */}
          {config.outfit === 'scarf' && (
            <>
              <rect x="4" y="12" width="9" height="3" fill={OUTLINE} />
              <rect x="5" y="13" width="7" height="1" fill="#f43f5e" />
              <rect x="10" y="13" width="2" height="4" fill="#e11d48" />
            </>
          )}
          {config.outfit === 'bowtie' && (
            <>
              <rect x="4" y="12" width="7" height="3" fill={OUTLINE} />
              <rect x="5" y="13" width="2" height="1" fill="#ef4444" />
              <rect x="8" y="13" width="2" height="1" fill="#ef4444" />
              <rect x="7" y="13" width="1" height="1" fill="#fde047" />
            </>
          )}
          {config.outfit === 'crown' && (
            <>
              <rect x="4" y="0" width="7" height="4" fill={OUTLINE} />
              <rect x="5" y="1" width="5" height="2" fill="#facc15" />
              <rect x="7" y="0" width="1" height="1" fill="#fde047" />
            </>
          )}
          {config.outfit === 'hat' && (
            <>
              <rect x="2" y="2" width="11" height="2" fill={OUTLINE} />
              <rect x="4" y="-2" width="7" height="5" fill={OUTLINE} />
              <rect x="5" y="-1" width="5" height="3" fill="#27272a" />
              <rect x="5" y="1" width="5" height="1" fill="#ef4444" />
            </>
          )}
          {config.outfit === 'shades' && (
            <>
              <rect x="3" y="6" width="4" height="2" fill="#09090b" />
              <rect x="8" y="6" width="4" height="2" fill="#09090b" />
              <rect x="7" y="6" width="1" height="1" fill="#09090b" />
              <rect x="4" y="6" width="1" height="1" fill="#38bdf8" />
            </>
          )}
          {config.outfit === 'backpack' && (
            <>
              <rect x="10" y="8" width="6" height="6" fill={OUTLINE} />
              <rect x="11" y="9" width="4" height="4" fill="#2563eb" />
              <rect x="12" y="10" width="2" height="2" fill="#93c5fd" />
            </>
          )}
        </g>
      </g>

      {isSleeping && (
        <text x="12" y="3" fontSize="5" fontWeight="bold" fill="#fef08a" className="anim-float-up">
          z
        </text>
      )}
    </g>
  );
}
