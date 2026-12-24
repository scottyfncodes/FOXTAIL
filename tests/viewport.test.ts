import { describe, expect, it } from 'vitest';
import { screenShortfall } from '../src/game/engine/Viewport';

const phone = { homeScreen: true, width: 402, height: 812, screenW: 402, screenH: 874 };

describe('filling the screen', () => {
  it('makes up the status bar an iPhone leaves out when opened from the Home Screen', () => {
    expect(screenShortfall(phone)).toBe(62);
  });
  it('trusts the window everywhere else', () => {
    expect(screenShortfall({ ...phone, height: 874 })).toBe(0);
    expect(screenShortfall({ ...phone, homeScreen: false })).toBe(0);
    expect(screenShortfall({ ...phone, width: 874, height: 402 })).toBe(0);
    expect(screenShortfall({ ...phone, height: 500 })).toBe(0);
    expect(screenShortfall({ homeScreen: true, width: 507, height: 1300, screenW: 1024, screenH: 1366 })).toBe(0);
  });
});
