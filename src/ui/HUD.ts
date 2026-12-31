import type { Game, ToastEvent } from '../game/engine/Game';
import { el } from './dom';
import { ZONES } from '../game/data/zones';
import { regionLabel } from '../game/systems/regions';
import { zoneAt } from '../game/data/worldMap';
import { isNight, minuteOfDay } from '../game/engine/Clock';
import { ModeBar } from './ModeBar';
import { ToastScheduler, MAX_VISIBLE, compactToasts } from '../game/systems/toasts';
import { coin, golfBallPortrait, golfRarityBadge, portrait } from './common';
import { specimenName } from '../game/data/plants';
import { findGolfBall } from '../game/data/golfBalls';
import { MusicControl } from './MusicControl';
import { icon, setIcon, type IconName } from './icons';

function formatClock(totalMinutes: number): string {
  const m = minuteOfDay(totalMinutes);
  const h24 = Math.floor(m / 60);
  const min = Math.floor(m % 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  return `${h12}:${min.toString().padStart(2, '0')} ${ampm}`;
}

/** What the action button says for each kind of thing nearby. */
const ACTION_VERBS: Record<string, string> = {
  truck: 'RIDE',
  spot: 'SNIP',
  wildPlant: 'SNIP',
  lantern: 'TAKE',
  market: 'SHOP',
  bed: 'OPEN',
  display: 'OPEN',
  foxFind: 'LOOK',
  houseDoor: 'HOME',
  greenhouseDoor: 'IN',
  greenhouseExit: 'OUT',
  frontDoor: 'OUT',
  rock: 'CLEAR',
  decor: 'MOVE',
  setDown: 'DROP',
  puttingMat: 'PUTT',
  miniGame: 'PLAY',
  plaque: 'LOOK',
  pumpkin: 'CARVE',
  ghost: 'WAVE',
};

/** What the prompt says, and for how long, when the action is pressed in the open. */
const NOTHING_IN_REACH = 'Nothing in reach';
const NOTHING_IN_REACH_MS = 900;

const WEATHER_ICON: Record<string, IconName> = { clear: 'sun', rain: 'rain', overcast: 'cloud' };

function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** Writes an inline style or attribute only when it changes: the HUD is updated every frame. */
function setStyle(node: HTMLElement, prop: 'display' | 'opacity', value: string) {
  if (node.style[prop] !== value) node.style[prop] = value;
}
function setAttr(node: Element, name: string, value: string) {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/** NEW GOLF BALL FOUND!, with the ball itself, its name and its rarity: small, and gone in a few seconds. */
function golfBallToast(t: ToastEvent): HTMLElement {
  const ball = findGolfBall(t.golfBall ?? '');
  const node = el('div', `toast ${t.kind} sig-${t.significance} golf-toast`);
  if (!ball) {
    node.textContent = t.text;
    return node;
  }
  node.setAttribute('aria-label', t.text);
  const info = el('div', 'golf-toast-info');
  info.append(el('div', 'golf-toast-head', 'New golf ball found!'));
  if (ball.hidden) info.append(el('div', 'golf-toast-was', `The ${ball.hidden.name}…`));
  info.append(el('div', 'golf-toast-name', ball.name), golfRarityBadge(ball.rarity));
  node.append(golfBallPortrait(ball, 40), info);
  return node;
}

/** IN YOUR FIELD JOURNAL: the plant itself, pressed onto the page, and its species' forms so far. */
function journalToast(t: ToastEvent): HTMLElement {
  const j = t.journal!;
  const complete = j.grown >= j.total && j.total > 1;
  const node = el('div', `toast ${t.kind} sig-${t.significance} journal-toast${complete ? ' complete' : ''}`);
  node.setAttribute('aria-label', t.text);
  const frame = el('div', 'journal-toast-frame');
  frame.append(portrait(j.defId, j.variantId, 3, 4, 44));
  const info = el('div', 'journal-toast-info');
  info.append(el('div', 'journal-toast-head', complete ? 'Species complete' : 'In your field journal'), el('div', 'journal-toast-name', specimenName(j.defId, j.variantId)));
  if (j.total > 1) {
    const dots = el('div', 'journal-toast-forms');
    for (let i = 0; i < j.total; i++) dots.appendChild(el('span', i < j.grown ? 'vdot on' : 'vdot'));
    dots.appendChild(el('span', 'journal-toast-count', `${j.grown} of ${j.total} forms`));
    info.append(dots);
  }
  node.append(frame, info);
  return node;
}

export class HUD {
  root = el('div', 'hud');
  /** Where, when and how much: one plant label, written small. */
  private zoneChip = el('div', 'hud-place');
  /** How much of this place she has grown over. */
  private coverLine = el('div', 'hud-cover');
  private timeChip = el('div', 'hud-chip');
  private weatherIcon = el('span', 'chip-icon');
  private clockText = document.createTextNode('');
  private nightIcon = icon('moon', 'ft-icon chip-icon');
  private coinChip = el('div', 'hud-chip coins');
  private coinText = document.createTextNode('');
  private journalBtn = el('button', 'icon-btn');
  private basketBtn = el('button', 'icon-btn');
  /**
   * One button for working the place with your hands. Outdoors it opens
   * the garden menu (bed, path, arrange); indoors it arranges the house.
   * While a tool is in hand it's the way to stop.
   */
  private toolBtn = el('button', 'icon-btn tool-btn');
  /** Shown only behind the wheel: park the truck and get out. */
  private truckBtn = el('button', 'icon-btn truck-btn');
  private landMenu = el('div', 'land-menu');
  private modeBar: ModeBar;
  private musicControl: MusicControl;
  private touch = el('div', 'touch-controls');
  private interactionPrompt = el('div', 'interaction-prompt');
  private promptLabel = document.createTextNode('');
  private toastStack = el('div', 'toast-stack');
  private toasts = new ToastScheduler<HTMLElement>();
  private joystickZone = el('div', 'joystick-zone');
  private joystickThumb = el('div', 'joystick-thumb');
  private actionBtn = el('button', 'action-btn', 'SNIP');
  private lastVerb = '';
  private live = true;
  private behindPanel = false;
  /** Until when (performance.now) the prompt says there's nothing in reach. */
  private nothingUntil = 0;

  onJournal: (() => void) | null = null;
  onBasket: (() => void) | null = null;
  private landMenuOpen = false;

  constructor(private game: Game) {
    const top = el('div', 'hud-top');
    const left = el('div', 'hud-label');
    this.coinChip.append(coin(), this.coinText);
    this.timeChip.append(this.weatherIcon, this.clockText, this.nightIcon);
    this.journalBtn.append(icon('journal'));
    this.basketBtn.append(icon('basket'));
    this.truckBtn.append(icon('truck'));
    setIcon(this.toolBtn, 'sprig');
    this.toolBtn.setAttribute('aria-label', 'Garden');
    const line = el('div', 'hud-line');
    line.append(this.timeChip, this.coinChip);
    left.append(this.zoneChip, this.coverLine, line);
    const right = el('div', 'hud-buttons');
    this.musicControl = new MusicControl(game.audio.music);
    right.append(this.musicControl.button, this.truckBtn, this.toolBtn, this.journalBtn, this.basketBtn);
    this.truckBtn.setAttribute('aria-label', 'Park the truck');
    this.truckBtn.title = 'Park here and get out';
    this.truckBtn.style.display = 'none';
    this.truckBtn.addEventListener('click', () => this.game.parkTruck());
    top.append(left, right);
    this.journalBtn.setAttribute('aria-label', 'Field journal');
    this.basketBtn.setAttribute('aria-label', 'Basket');

    this.joystickZone.append(this.joystickThumb);
    const touch = this.touch;
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouchDevice) {
      touch.append(this.joystickZone, this.actionBtn);
    }

    this.modeBar = new ModeBar(game);
    this.buildLandMenu();
    this.interactionPrompt.append(el('kbd', undefined, 'E'), this.promptLabel);
    this.root.append(top, this.interactionPrompt, touch, this.landMenu, this.musicControl.menu, this.modeBar.root);
    // News sits beside the HUD in the game's own layer: over the world and
    // the HUD, faintly through an open panel's backdrop, and (see
    // setLandMenu) under a menu the player has just opened.
    (document.getElementById('app') ?? document.body).appendChild(this.toastStack);

    this.musicControl.button.addEventListener('click', () => this.setLandMenu(false));
    this.journalBtn.addEventListener('click', () => this.onJournal?.());
    this.basketBtn.addEventListener('click', () => this.onBasket?.());
    this.toolBtn.addEventListener('click', () => {
      if (this.game.tools.active) return this.game.cancelTool();
      if (this.game.state.player.inGreenhouse) {
        this.setLandMenu(false);
        this.game.beginArrange();
      } else this.setLandMenu(!this.landMenuOpen);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.landMenuOpen) this.setLandMenu(false);
    });
    this.game.input.bindJoystick(this.joystickZone, this.joystickThumb);
    this.game.input.bindActionButton(this.actionBtn);
    this.game.onToast = (t) => this.showToast(t);
    this.game.onNothingInReach = () => this.nothingInReach();
  }

  private buildLandMenu() {
    const item = (mark: IconName, label: string, onClick: () => void) => {
      const b = el('button', 'land-item');
      b.append(icon(mark, 'ft-icon land-icon'), el('span', 'land-label', label));
      b.addEventListener('click', () => {
        this.setLandMenu(false);
        onClick();
      });
      return b;
    };
    this.landMenu.append(
      item('bedRect', 'Dig a bed', () => this.game.beginBed('rect')),
      item('bedRound', 'Round bed', () => this.game.beginBed('oval')),
      item('path', 'Carve a path', () => this.game.beginPath()),
      item('clearSquare', 'Clear a square', () => this.game.beginClearing('square')),
      item('clearCircle', 'Clear a circle', () => this.game.beginClearing('circle')),
      item('chair', 'Arrange the garden', () => this.game.beginArrange())
    );
    this.landMenu.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  private setLandMenu(open: boolean) {
    if (open) this.musicControl.setOpen(false);
    this.landMenuOpen = open;
    this.landMenu.classList.toggle('open', open);
    // A menu she has just opened is read first: news waits underneath it.
    this.toastStack.classList.toggle('under-menu', open);
  }

  /**
   * Behind the title screen the HUD is not there at all: not seen, not
   * focused, not announced. It comes alive when Ellen steps outside.
   */
  setLive(live: boolean) {
    this.live = live;
    this.root.classList.toggle('offstage', !live);
    this.syncInert();
  }

  /** With a panel open the HUD stays in view behind it, but out of reach of the keyboard and screen readers. */
  setBehindPanel(behind: boolean) {
    this.behindPanel = behind;
    this.syncInert();
  }

  private syncInert() {
    this.root.toggleAttribute('inert', !this.live || this.behindPanel);
  }

  /** The action was pressed with nothing in reach: say so, briefly, rather than say nothing. */
  private nothingInReach() {
    this.nothingUntil = performance.now() + NOTHING_IN_REACH_MS;
    this.actionBtn.classList.remove('nod', 'no');
    void this.actionBtn.offsetWidth;
    this.actionBtn.classList.add('no');
  }

  private showToast(t: ToastEvent) {
    const node = t.golfBall ? golfBallToast(t) : t.journal ? journalToast(t) : el('div', `toast ${t.kind} sig-${t.significance}`, t.text);
    node.setAttribute('role', 'status');
    this.toasts.push(node, t.text, t.significance, performance.now(), t.opts);
    this.pumpToasts();
  }

  private pumpToasts() {
    // On a short screen, one message at a time: stacked, they'd reach Ellen.
    this.toasts.maxVisible = compactToasts(window.innerWidth, window.innerHeight) ? 1 : MAX_VISIBLE;
    const { show, hide } = this.toasts.tick(performance.now());
    for (const node of hide) {
      node.classList.add('leaving');
      setTimeout(() => node.remove(), 450);
    }
    for (const node of show) this.toastStack.appendChild(node);
  }

  // Called every frame: only touch the DOM when what's shown actually changes.
  update() {
    this.pumpToasts();
    const state = this.game.state;
    const zone = state.player.inGreenhouse ? 'greenhouse' : zoneAt(Math.floor(state.player.x), Math.floor(state.player.y));
    const cover = zone === 'greenhouse' ? 0 : this.game.lush.zoneCover[zone] ?? 0;
    const room = this.game.currentRoom();
    const place = room === 'living' ? 'Home' : zone === 'greenhouse' ? ZONES.greenhouse.name : regionLabel(state, zone);
    setText(this.zoneChip, place);
    setText(this.coverLine, cover >= 0.01 ? `${Math.round(cover * 100)}% yours` : '');
    setText(this.coinText, String(state.coins));
    const tools = this.game.tools.active;
    setIcon(this.toolBtn, tools ? 'stop' : state.player.inGreenhouse ? 'chair' : 'sprig');
    setStyle(this.truckBtn, 'display', this.game.riding() ? '' : 'none');
    setAttr(this.toolBtn, 'aria-label', tools ? 'Stop' : state.player.inGreenhouse ? 'Arrange the house' : 'Garden');
    if (state.player.inGreenhouse && this.landMenuOpen) this.setLandMenu(false);
    this.root.classList.toggle('tool-active', tools);
    this.root.classList.toggle('looking-out', this.game.lookingOut);
    this.root.classList.toggle('arrange-active', this.game.tools.mode.kind === 'arrange' || this.game.tools.mode.kind === 'yard');
    this.modeBar.update();
    const night = isNight(state.clock.totalMinutes);
    setIcon(this.weatherIcon, WEATHER_ICON[state.weather.condition] ?? 'sun');
    setText(this.clockText, formatClock(state.clock.totalMinutes));
    setStyle(this.nightIcon, 'display', night ? '' : 'none');
    // On a clear night the moon says it all.
    setStyle(this.weatherIcon, 'display', night && state.weather.condition === 'clear' ? 'none' : '');

    const n = tools ? null : this.game.nearest;
    const nothing = !n && !tools && performance.now() < this.nothingUntil;
    this.interactionPrompt.classList.toggle('visible', !!n || nothing);
    this.interactionPrompt.classList.toggle('nothing', nothing);
    if (nothing) setText(this.promptLabel, NOTHING_IN_REACH);
    setStyle(this.actionBtn, 'opacity', n ? '1' : '0.55');
    // Something in reach: the button wakes up, and gives a small nod each time it's something new.
    const verb = n ? ACTION_VERBS[n.kind] ?? 'GO' : '';
    if (verb !== this.lastVerb) {
      this.actionBtn.classList.toggle('ready', !!n);
      if (n) {
        this.actionBtn.classList.remove('nod');
        void this.actionBtn.offsetWidth;
        this.actionBtn.classList.add('nod');
      }
      this.lastVerb = verb;
    }
    if (!n) return;
    setText(this.promptLabel, n.label);
    setText(this.actionBtn, verb);
  }
}
