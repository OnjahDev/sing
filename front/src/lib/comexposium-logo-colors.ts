/**
 * Bleu des tracés « texte » du logo Comexposium (SVG officiels).
 * - `Logo_Comexposium.svg` (UI claire) : `#151E37`
 * - `Logo_Comexposium_dark.svg` (UI sombre) : `#A3C9F0`
 */
export const COMEXPOSIUM_LOGO_BLUE_LIGHT_UI = "#151E37"
export const COMEXPOSIUM_LOGO_BLUE_DARK_UI = "#A3C9F0"

export function comexposiumLogoBlueHex(isDarkUi: boolean): string {
  return isDarkUi ? COMEXPOSIUM_LOGO_BLUE_DARK_UI : COMEXPOSIUM_LOGO_BLUE_LIGHT_UI
}
