import './styles/main.css';
import { Game } from './game/engine/Game';
import { isOctober, onThemeChange } from './game/season';
import { HUD } from './ui/HUD';
import { Panel } from './ui/Panel';
import { JournalPanel } from './ui/JournalPanel';
import { BasketPanel } from './ui/BasketPanel';
import { GreenhousePanel } from './ui/GreenhousePanel';
import { MarketPanel } from './ui/MarketPanel';
import { StartOverlay } from './ui/StartOverlay';
import { PlantCard } from './ui/PlantCard';
import { GroundCard } from './ui/GroundCard';
import { PuttingPanel } from './ui/PuttingPanel';
import { PondPanel } from './ui/PondPanel';
import { RockSkipPanel } from './ui/minigames/RockSkipPanel';
import { GardenMazePanel } from './ui/minigames/GardenMazePanel';
import { CatLaserPanel } from './ui/minigames/CatLaserPanel';
import { StickFetchPanel } from './ui/minigames/StickFetchPanel';
import { FrogJumpPanel } from './ui/minigames/FrogJumpPanel';
import type { MiniGameId } from './game/systems/minigames';
import type { MiniGamePanel } from './ui/MiniGamePanel';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const game = new Game(canvas);

// October dresses the HUD and the panels too: orange and violet, not teal.
const applyThemeClass = () => document.body.classList.toggle('theme-october', isOctober());
applyThemeClass();
onThemeChange(applyThemeClass);

const hud = new HUD(game);
// Until Ellen steps outside, the title screen is the only thing there.
hud.setLive(false);
// And with a panel open, the HUD behind it is out of reach.
Panel.onModalChange = (anyOpen) => hud.setBehindPanel(anyOpen);
document.getElementById('app')!.appendChild(hud.root);

const journal = new JournalPanel(game);
const basket = new BasketPanel(game);
const greenhouse = new GreenhousePanel(game);
const market = new MarketPanel(game);
const plantCard = new PlantCard(game);
const groundCard = new GroundCard(game);
const putting = new PuttingPanel(game);
const pond = new PondPanel(game);
// The little games around the property, each opened by walking up to where it's set up.
const miniGames: Record<MiniGameId, MiniGamePanel> = {
  rockSkip: new RockSkipPanel(game),
  gardenMaze: new GardenMazePanel(game),
  catLaser: new CatLaserPanel(game),
  stickFetch: new StickFetchPanel(game),
  frogJump: new FrogJumpPanel(game),
};

hud.onJournal = () => journal.open();
game.onOpenRegions = () => journal.open('regions');
hud.onBasket = () => basket.open();
game.onOpenGreenhouse = (target) => greenhouse.open(target);
game.onOpenMarket = () => market.open();
game.onOpenPond = (id) => pond.open(id);
game.onOpenPutting = (course) => putting.openCourse(course);
game.onOpenMiniGame = (id) => miniGames[id]?.open();
game.onOpenPlantCard = (id) => plantCard.open(id);
game.onOpenGroundCard = (target) => groundCard.open(target);
game.onStateTouched = () => {
  journal.refresh();
  basket.refresh();
  greenhouse.refresh();
  market.refresh();
  plantCard.refresh();
  groundCard.refresh();
  pond.refresh();
};
game.onFrame = () => hud.update();

if (import.meta.env.DEV) {
  (window as unknown as { __foxtail: unknown }).__foxtail = { game, putting, miniGames };
}

// Any tap or key, anywhere — the title screen, a panel, the HUD — may start
// audio or wake it after iOS paused it, so the music is there from the first touch.
for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) {
  window.addEventListener(type, () => game.audio.init(), { capture: true, passive: true });
}

let playing = false;
// A read-only window onto the run, for play-testing tools: where things stand, never a way to change them.
(window as unknown as { __game: unknown }).__game = {
  get state() {
    return playing ? 'playing' : 'title';
  },
  get time() {
    return game.state.clock.totalMinutes;
  },
  get day() {
    return Math.floor(game.state.clock.totalMinutes / 1440) + 1;
  },
  get coins() {
    return game.state.coins;
  },
  get plants() {
    return Object.keys(game.state.plants).length;
  },
  get species() {
    return Object.keys(game.state.collection).length;
  },
  get basket() {
    return game.state.basket.length;
  },
  get x() {
    return game.state.player.x;
  },
  get y() {
    return game.state.player.y;
  },
};

new StartOverlay(
  () => {
    playing = true;
    hud.setLive(true);
    game.audio.init();
    return game.start();
  },
  () => game.resetToNewGame(),
  game.isNew,
  () => {
    const s = game.state;
    return {
      day: Math.floor(s.clock.totalMinutes / 1440) + 1,
      plants: Object.keys(s.plants).length,
      species: Object.keys(s.collection).length,
      coins: s.coins,
      awayMs: Math.max(0, Date.now() - s.clock.lastRealTimestamp),
    };
  }
);

game.prepare();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    import('virtual:pwa-register').then(({ registerSW }) => {
      registerSW({ immediate: true });
    }).catch(() => {
      // PWA plugin not available in this build mode; safe to ignore.
    });
  });
}
