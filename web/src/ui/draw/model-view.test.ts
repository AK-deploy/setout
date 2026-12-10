import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../ModelView.tsx', import.meta.url), 'utf8');

describe('the model view', () => {
  it('the view is fitted and lettered', () => {
    for (const call of ['fitView(', 'gridBubbles(', 'boundsOf(', 'nearestWithin(', '<SightLayer']) expect(source).toContain(call);
    expect(source).toContain('role="application"');
    expect(source).toContain('tabIndex={0}');
    for (const key of ['ArrowRight', 'ArrowLeft', 'onStep']) expect(source).toContain(key);
    expect(source).toMatch(/export interface ModelViewHandle \{[^}]*turn\([^}]*zoom\(/s);
    expect(source).not.toContain('maxDistance = span');
    expect(source).not.toContain('minDistance = 2;');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}(?![\w-])/);
    expect(source).toContain('paperModel(');
    expect(source).toContain('tokenColours(');
  });

  it('the picked element is sighted', () => {
    for (const call of ['sightLayout(', 'textWidths(', '<SightLeader', 'createPortal(']) expect(source).toContain(call);
    expect(source).toMatch(/interface Props \{[\s\S]*sight\?:[\s\S]*leaderTo\?:[\s\S]*leaderHost\?:[\s\S]*rest\?:/);
    expect(source).toMatch(/<SightLayer[^>]*rest=[^>]*press=/s);
    expect(source).toMatch(/<SightLeader[^>]*clip=/);
    expect(source).toMatch(/controls\.addEventListener\('change', onChange\)/);
    expect(source).toMatch(/const onChange = \(\) => \{[^}]*setTimeout\([^}]*300\)/s);
    const start = source.indexOf('const loop = () => {');
    const end = source.indexOf('\n    };', start);
    expect(start).toBeGreaterThan(-1);
    const loop = source.slice(start, end);
    expect(loop).toContain('place(');
    expect(loop).not.toContain('setRoute(');
    expect(loop).not.toContain('setTagAt(');
  });
});
