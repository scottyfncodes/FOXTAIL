import { describe, expect, it } from 'vitest';
import rendererSource from '../src/game/world/Renderer.ts?raw';
import { sunAt } from '../src/game/world/SceneryArt';
import { shoreX } from '../src/game/world/CreekArt';
import { lookZoneAt } from '../src/game/world/GroundArt';
import { CREEK_WATER, GRID_H, GRID_W, isWater, zoneAt } from '../src/game/data/worldMap';

describe('the sun over the valley', () => {
  it('always throws shadows down and to the right, longer at the ends of the day', () => {
    for (let m = 0; m < 1440; m += 10) {
      const s = sunAt(m);
      expect(s.sx).toBeGreaterThan(0);
      expect(s.sy).toBeGreaterThan(0);
    }
    const reach = (h: number) => Math.hypot(sunAt(h * 60).sx, sunAt(h * 60).sy);
    expect(reach(18.5)).toBeGreaterThan(reach(12.5));
    expect(reach(7)).toBeGreaterThan(reach(12.5));
  });

  it('never jumps from one minute to the next', () => {
    for (let m = 0; m < 1440; m++) {
      const a = sunAt(m);
      const b = sunAt(m + 1);
      expect(Math.abs(a.sx - b.sx) + Math.abs(a.sy - b.sy) + Math.abs(a.alpha - b.alpha)).toBeLessThan(0.1);
    }
  });

  it('fades the shadows under cloud', () => {
    expect(sunAt(12 * 60, 1).alpha).toBeLessThan(sunAt(12 * 60, 0).alpha);
  });
});

describe('what the ground looks like against what it is', () => {
  it('keeps the drawn shoreline close to where Ellen can really stand', () => {
    for (let y = 0; y < GRID_H; y += 0.25) {
      expect(Math.abs(shoreX(-1, y) - CREEK_WATER.x)).toBeLessThan(0.75);
      expect(Math.abs(shoreX(1, y) - (CREEK_WATER.x + CREEK_WATER.w))).toBeLessThan(0.75);
    }
  });

  it('only wavers the borders between zones, never moving one more than a few tiles', () => {
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const look = lookZoneAt(x, y);
        if (look === zoneAt(x, y)) continue;
        let near = false;
        for (let dy = -4; dy <= 4 && !near; dy++) for (let dx = -4; dx <= 4 && !near; dx++) near = zoneAt(x + dx, y + dy) === look;
        expect(near, `${x},${y} drawn as ${look}`).toBe(true);
      }
    }
  });

  it('lays the bridge decks over everything that grows', () => {
    const paint = rendererSource.slice(rendererSource.indexOf('paintCreekBed(ctx'));
    expect(paint.indexOf('paintBridgeDecks(')).toBeGreaterThan(paint.indexOf('this.carpetTile('));
    expect(isWater(CREEK_WATER.x + 1, 5)).toBe(true);
  });
});

describe('plants in garden beds', () => {
  it('lets go of the bed before drawing the plant, so leaves overhang the edging uncut', () => {
    const from = rendererSource.indexOf('private drawWildPlant(');
    const draw = rendererSource.slice(from, rendererSource.indexOf('private hidesSomething(', from));
    const clipped = draw.indexOf('ctx.clip(');
    const freed = draw.indexOf('if (bed) ctx.restore()');
    expect(clipped).toBeGreaterThan(-1);
    expect(freed).toBeGreaterThan(clipped);
    expect(draw.indexOf('this.blitPlantSprite(')).toBeGreaterThan(freed);
  });
});
