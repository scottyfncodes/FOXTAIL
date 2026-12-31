import { el, clear } from './dom';
import { TitleScene } from './TitleScene';

/** What a returning player sees at a glance before stepping back outside. */
export interface StartSummary {
  /** Game days since the valley was first walked into. */
  day: number;
  plants: number;
  species: number;
  coins: number;
  /** Real milliseconds since the last visit. */
  awayMs: number;
}

/** "3 days", "2 hours", "a few minutes". */
export function awayText(ms: number): string {
  const m = Math.floor(ms / 60000);
  if (m < 5) return 'a moment';
  if (m < 60) return `${m} minutes`;
  const h = Math.floor(m / 60);
  if (h < 48) return h === 1 ? 'an hour' : `${h} hours`;
  const d = Math.floor(h / 24);
  return `${d} days`;
}

export class StartOverlay {
  root = el('div', 'start-overlay');
  private startBtn: HTMLButtonElement | null = null;
  /** Holds the hills' share of the screen open under the card. */
  private hills = el('div', 'start-hills');
  private scene = new TitleScene(this.hills);

  constructor(
    /** Steps outside; settles once there's a valley to see behind this. */
    private onStart: () => Promise<void> | void,
    private onReset: () => void,
    isNew: boolean,
    private summary: () => StartSummary | null = () => null
  ) {
    // A modal over the game until you step outside: its own landmark for screen readers.
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Foxtail');
    this.render(isNew);
    document.body.appendChild(this.root);
    this.scene.fit();
    window.addEventListener('keydown', this.onKey);
  }

  private render(isNew: boolean) {
    clear(this.root);
    // The scene: the valley, stars over it, drifting fireflies.
    this.root.appendChild(this.scene.root);
    const sky = el('div', 'start-sky');
    for (let i = 0; i < 40; i++) {
      const x = (i * 37 + 11) % 100;
      const y = ((i * 53 + 7) % 38) + 2;
      // None behind the words.
      if (window.innerHeight < 500 && x > 50 && y > 8) continue;
      if (y > 12 && x > 6 && x < 94 && (window.innerWidth < 720 || (x > 32 && x < 68))) continue;
      const s = el('i', 'start-star');
      s.style.left = `${x}%`;
      s.style.top = `${y}%`;
      s.style.animationDelay = `${(i * 0.7) % 5}s`;
      s.style.opacity = `${0.35 + ((i * 29) % 60) / 100}`;
      sky.appendChild(s);
    }
    this.root.appendChild(sky);
    this.root.appendChild(this.hills);
    const flies = el('div', 'start-fireflies');
    for (let i = 0; i < 14; i++) {
      const f = el('i', 'start-firefly');
      f.style.left = `${(i * 41 + 19) % 100}%`;
      f.style.top = `${55 + ((i * 23) % 35)}%`;
      f.style.animationDuration = `${6 + (i % 5) * 1.5}s`;
      f.style.animationDelay = `${(i * 1.3) % 6}s`;
      flies.appendChild(f);
    }
    this.root.appendChild(flies);
    // In October: a big low moon, and bats going across it (hidden otherwise).
    const moon = el('div', 'start-moon');
    this.root.appendChild(moon);
    const bats = el('div', 'start-bats');
    for (let i = 0; i < 7; i++) {
      const b = el('i', 'start-bat', '🦇');
      b.style.top = `${8 + ((i * 17) % 30)}%`;
      b.style.animationDelay = `${i * 1.7}s`;
      b.style.animationDuration = `${9 + (i % 3) * 2}s`;
      b.style.fontSize = `${20 + (i % 3) * 7}px`;
      bats.appendChild(b);
    }
    this.root.appendChild(bats);

    const card = el('div', 'start-card');
    // Two groups, the name and what to do: stacked upright, side by side on a phone held sideways.
    const brand = el('div', 'start-brand');
    const body = el('div', 'start-body');
    brand.appendChild(el('h1', undefined, 'Foxtail'));
    brand.appendChild(el('div', 'start-tagline', 'a quiet game about wild houseplants'));
    brand.appendChild(el('div', 'start-october', 'something is out there tonight'));
    card.append(brand, body);

    const sum = isNew ? null : this.summary();
    if (sum) {
      const row = el('div', 'start-stats');
      const stat = (value: number, label: string) => {
        const cell = el('div', 'start-stat');
        cell.appendChild(el('span', 'start-stat-value', value.toLocaleString('en-GB')));
        cell.appendChild(el('span', 'start-stat-label', label));
        row.appendChild(cell);
      };
      stat(sum.day, 'day');
      stat(sum.plants, 'growing');
      stat(sum.species, 'found');
      stat(sum.coins, 'coins');
      body.appendChild(row);
      body.appendChild(el('p', undefined, `You’ve been away ${awayText(sum.awayMs)}. Your plants have been growing without you, and the valley may look a little different.`));
    } else {
      body.appendChild(
        el(
          'p',
          undefined,
          'You’re Ellen, a plant collector, and Scout (scruffy, one-eyed, never far) is at your side. A little greenhouse, an empty market stall, and a whole valley of wild houseplants waiting to be found. Somewhere out there, a fox knows where the rarest ones grow.'
        )
      );
    }

    const btn = el('button', 'primary-btn', isNew ? 'Step Outside' : 'Continue');
    btn.addEventListener('click', async () => {
      if (this.root.classList.contains('going')) return;
      // The words go at once; the hills stay until the valley's there to take their place.
      this.root.classList.add('going');
      window.removeEventListener('keydown', this.onKey);
      await this.onStart();
      this.root.classList.add('leaving');
      window.setTimeout(() => {
        this.scene.dispose();
        this.root.remove();
      }, 420);
    });
    body.appendChild(btn);

    if (!isNew) {
      const resetLink = el('button', 'start-reset', 'Start a new game');
      resetLink.addEventListener('click', () => {
        if (confirm('This will erase your current progress. Start fresh?')) {
          this.onReset();
          this.render(true);
          this.scene.fit();
        }
      });
      body.appendChild(resetLink);
    }
    this.root.appendChild(card);
    const foot = el('footer', 'start-foot');
    // Two halves, so a narrow screen breaks the line between them and never mid-list.
    const cast = el('div', 'start-cast');
    cast.append(el('span', 'start-cast-part', 'Ellen · Scout · Scott'), el('span', 'start-cast-sep', ' · '), el('span', 'start-cast-part', 'Ranger · and the fox'));
    foot.appendChild(cast);
    const maker = el('a', 'start-maker', 'by HaveAnApp');
    maker.setAttribute('href', 'https://haveanapp.com');
    maker.setAttribute('target', '_blank');
    maker.setAttribute('rel', 'noopener');
    maker.setAttribute('data-haveanapp', '');
    foot.appendChild(maker);
    this.root.appendChild(foot);
    this.startBtn = btn;
  }

  /**
   * The one thing to do here is already under the keys: with nothing else
   * chosen, Enter or Space steps outside. (A button that has been tabbed to
   * answers for itself.)
   */
  private onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (!this.root.isConnected || this.root.classList.contains('going')) return;
    const at = document.activeElement;
    if (at && at !== document.body && at !== document.documentElement) return;
    e.preventDefault();
    this.startBtn?.click();
  };
}
