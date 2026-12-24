/** Taller than any status bar: past this, the window really is smaller than the screen. */
const MOST = 80;

/**
 * Opened from an iPhone's Home Screen, the page is drawn under the status
 * bar but told it is shorter by that bar's height, which leaves a bare
 * strip along the bottom. This is how many pixels it was told too few;
 * nought anywhere the window can be believed.
 */
export function screenShortfall(v: { homeScreen: boolean; width: number; height: number; screenW: number; screenH: number }): number {
  if (!v.homeScreen || v.width > v.height) return 0;
  // An iPad can give the page only part of the screen.
  if (Math.abs(v.width - Math.min(v.screenW, v.screenH)) > 1) return 0;
  const missing = Math.max(v.screenW, v.screenH) - v.height;
  return missing > 0 && missing <= MOST ? missing : 0;
}

/** The screen the game has to fill, telling the stylesheet about any shortfall (`--short`) as it goes. */
export function fillScreen(): { w: number; h: number } {
  const w = window.innerWidth;
  const short = screenShortfall({
    homeScreen: (navigator as { standalone?: boolean }).standalone === true,
    width: w,
    height: window.innerHeight,
    screenW: window.screen.width,
    screenH: window.screen.height,
  });
  document.documentElement.style.setProperty('--short', `${short}px`);
  return { w, h: window.innerHeight + short };
}
