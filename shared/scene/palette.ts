import type { ElementKind } from '../types.js';

/** One colour per kind of element, the same in the viewer, the overlay and the design picture. */
export const KIND_COLOUR: Record<ElementKind, string> = {
  column: '#2563eb',
  beam: '#0891b2',
  plinth_beam: '#0f766e',
  slab: '#94a3b8',
  wall: '#c2410c',
  chajja: '#b45309',
  starter_bars: '#dc2626',
  guardrail: '#eab308',
  scaffold: '#65a30d',
  props: '#9333ea',
  pad: '#94a3b8',
  unit: '#111111',
};

export const LAYERS = [
  { id: 'structure', label: 'Structure', kinds: ['column', 'beam', 'plinth_beam', 'slab', 'chajja'] },
  { id: 'steel', label: 'Starter bars', kinds: ['starter_bars'] },
  { id: 'masonry', label: 'Brickwork', kinds: ['wall'] },
  { id: 'temporary', label: 'Safety and temporary works', kinds: ['guardrail', 'scaffold', 'props'] },
  { id: 'equipment', label: 'Equipment', kinds: ['pad', 'unit'] },
] as const satisfies readonly { id: string; label: string; kinds: readonly ElementKind[] }[];

export type LayerId = (typeof LAYERS)[number]['id'];

export type EquipmentLayerId = 'equipment';

export function layerOf(kind: ElementKind): LayerId {
  return LAYERS.find((l) => (l.kinds as readonly ElementKind[]).includes(kind))?.id ?? 'structure';
}
