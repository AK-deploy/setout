import { describe, expect, it } from 'vitest';
import { isFloorSheet } from '../../../../shared/place/sheet';
import { getDemo } from '../../lib/project';
import { builtInJob, floorPlace, jobFacts, plantProject } from './jobs';

describe('what the start page needs of a job', () => {
  it('the sample plant job', () => {
    const project = plantProject();
    const facts = jobFacts(project, 'en');
    expect(facts).toMatchObject({
      id: 'plant-sample',
      name: 'Plant building, sample job',
      sub: 'Level 3 plant room',
      mark: 'F3',
      check: '/units/plant-sample/F3?from=home',
      open: '/units/plant-sample/F3?from=home',
    });
    expect(facts.floor?.id).toBe('F3');
    expect(facts.places).toEqual([
      { key: 'sheets', to: '/sheets/plant-sample' },
      { key: 'units', to: '/units/plant-sample/F3?from=home' },
      { key: 'records', to: '/records/plant-sample' },
    ]);
    const hi = jobFacts(project, 'hi');
    expect(hi.name).toBe('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(hi.sub).toBe('लेवल 3 प्लांट रूम');
  });

  it('the built-in block', () => {
    const facts = jobFacts(getDemo(), 'en');
    expect(facts.name).toBe('Shanti Residency Block A');
    expect(facts.sub).toBe('Baner, Pune');
    expect(facts.mark).toBe('P1');
    expect(facts.floor).toBeUndefined();
    expect(facts.check).toBe('/site');
    expect(facts.open).toBe('/sheets/shanti-a');
    expect(facts.places.map((p) => p.key)).toEqual(['sheets']);
    const hi = jobFacts(getDemo(), 'hi');
    expect(hi.name).toBe('शांति रेज़िडेंसी ब्लॉक A');
    expect(hi.sub).toBe('बाणेर, पुणे');
  });

  it('a project a person made', () => {
    const own = { ...getDemo(), id: 'own-1', name: 'Tower C · Phase 2' };
    for (const lang of ['en', 'hi'] as const) {
      const facts = jobFacts(own, lang);
      expect(facts.name).toBe('Tower C Phase 2');
      expect(facts.check).toBe('/a/own-1/P1');
      expect(facts.open).toBe('/sheets/own-1');
    }
    const bare = jobFacts({ ...own, anchors: [] }, 'en');
    expect(bare.mark).toBeUndefined();
    expect(bare.check).toBe('/sheets/own-1');
  });

  it('built in or not', () => {
    expect(builtInJob('shanti-a')?.id).toBe('shanti-a');
    const plant = builtInJob('plant-sample');
    expect(plant?.id).toBe('plant-sample');
    expect(builtInJob('plant-sample')).toBe(plant);
    expect(builtInJob('own-1')).toBeUndefined();
  });

  it("a floor sheet's place", () => {
    const project = plantProject();
    const f3 = project.anchors.find(isFloorSheet)!;
    expect(floorPlace(project, f3)).toEqual(['Level 3 plant room', 'लेवल 3 प्लांट रूम']);
  });
});
