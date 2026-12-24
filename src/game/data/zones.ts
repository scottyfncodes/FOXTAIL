import type { ZoneId } from '../types';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  blurb: string;
  ambient: string; // description of soundscape, used for subtle audio cue selection
  tint: string; // subtle atmospheric color used in rendering
  groundColors: string[]; // palette for procedural ground texture
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  greenhouse: {
    id: 'greenhouse',
    name: "Ellen's Greenhouse",
    blurb: 'Warm glass and old wood. Her laboratory, nursery, and workshop, and Scout\'s favorite place to nap.',
    ambient: 'creaking wood, dripping condensation, muffled wind',
    tint: '#2a4038',
    groundColors: ['#5a4632', '#4d3c2a'],
  },
  meadow: {
    id: 'meadow',
    name: 'The Meadow',
    blurb: 'Open grass, warm light, the hum of bees.',
    ambient: 'wind through grass, bees, distant birdsong',
    tint: '#3c5a3a',
    groundColors: ['#64904a', '#7ca554', '#4c7a42'],
  },
  woodland: {
    id: 'woodland',
    name: 'The Woodland',
    blurb: 'Dappled shade beneath old trees.',
    ambient: 'rustling canopy, woodpeckers, creaking branches',
    tint: '#233c2e',
    groundColors: ['#46653a', '#58743e', '#33502f'],
  },
  creek: {
    id: 'creek',
    name: 'The Creek',
    blurb: 'Cold, moving water over smooth stone.',
    ambient: 'running water, dragonfly wings, frogs',
    tint: '#254a4d',
    groundColors: ['#5b7040', '#6b7f48', '#4b6139'],
  },
  dampForest: {
    id: 'dampForest',
    name: 'The Damp Forest',
    blurb: 'Thick moss and heavy air. Things grow strangely here.',
    ambient: 'dripping water, muffled silence, distant owls',
    tint: '#1c3330',
    groundColors: ['#2f5040', '#3b5d45', '#234035'],
  },
  rockyClearing: {
    id: 'rockyClearing',
    name: 'The Rocky Clearing',
    blurb: 'Sun-baked stone and thin, hardy soil.',
    ambient: 'wind over stone, cicadas, lizards skittering',
    tint: '#4a4230',
    groundColors: ['#9a8762', '#ae9a70', '#867350'],
  },
  overgrownClearing: {
    id: 'overgrownClearing',
    name: 'The Overgrown Clearing',
    blurb: 'Something outcompeted everything else here.',
    ambient: 'buzzing insects, rustling brambles',
    tint: '#3a3f22',
    groundColors: ['#66793a', '#7b8a40', '#505f2f'],
  },
};

export const ZONE_LIST: ZoneDef[] = Object.values(ZONES);
