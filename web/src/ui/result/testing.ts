/**
 * Test help for the result screens (a finding, a mark, a check, the five that need a person). No file of the product imports it.
 * No vi.mock here: a test that needs the picture mocks '../draw/useRunImage' itself.
 */

import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CheckRun, Mark } from '../../../../shared/api';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';

let counter = 100;
export function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${n} · second floor`,
    status,
    confidence: status === 'not_assessed' ? 0 : 0.95,
    box: [0.554, 0.309, 0.571, 0.361],
    note: '',
    severity: deviation ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook: 'none',
    ...over,
  };
}

export const mark = (n: number): Mark => ({ n, elementId: `E${n}`, box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 });

export function run(findings: Finding[], over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'x',
    createdAt: '2026-12-08T08:21:00Z',
    projectId: 'shanti-a',
    projectName: 'Shanti Residency Block A',
    anchorId: 'P1',
    source: 'upload',
    mode: 'live',
    model: 'gemini-3.5-flash',
    appVersion: '1',
    durationMs: 96000,
    usage: { inputTokens: 1, outputTokens: 1 },
    costUsd: 0.05,
    costInr: 3.97,
    width: 1200,
    height: 900,
    marks: findings.map((f) => mark(f.n)),
    findings,
    warnings: [],
    hashes: { photo: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90', design: 'f'.repeat(64) },
    images: { photo: '/api/checks/x/image/photo', design: '/api/checks/x/image/design' },
    view: { focalPx: 1800, atM: 6, eye: [4, -3], towards: [0, 1], outlineErrorCm: 16.9 },
    ...over,
  } as unknown as CheckRun;
}

export const passes = (from: number, count: number): Finding[] => Array.from({ length: count }, (_, i) => finding(from + i, 'as_designed'));

/** Five need a person (51 the worst) and 70 seen built: 75 in all. */
export const five = (): Finding[] => [
  finding(2, 'shifted', { confidence: 0.93 }),
  finding(19, 'missing', { confidence: 0.96 }),
  finding(51, 'missing', { confidence: 0.9 }),
  finding(56, 'cannot_judge', { confidence: 0.58, secondLook: 'disagreed', severity: 'high' }),
  finding(68, 'different', { confidence: 0.8, severity: 'medium' }),
  ...passes(200, 70),
];

export const count = (markup: string, needle: string): number => markup.split(needle).length - 1;
export const decision = (verdict: 'confirmed' | 'dismissed') => ({ verdict, at: '2026-12-08T09:00:00Z' }) as const;

export function render(node: ReactNode, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));
}

export const footOf = (markup: string): string => markup.slice(markup.indexOf('<footer'), markup.indexOf('</footer>'));

/** The eight of the sample story's view P1: three not built (19, 56, 68), five that cannot be judged (2, 5, 6, 7, 29), and 67 seen built: 75 in all. */
export const eight = (): Finding[] => [
  finding(19, 'missing', { label: 'Column B3 · second floor', elementId: 'COL-S2-B3', confidence: 0.96, secondLook: 'agreed', why: 'A column that is not there leaves the beams and slab above it without their support. Stop loading that bay until the structural engineer has seen it.', reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)', note: 'No column is visible at B3.' }),
  finding(56, 'missing', { kind: 'starter_bars', label: 'Starter bars, column B3 · above second floor', confidence: 0.97 }),
  finding(68, 'missing', { kind: 'chajja', label: 'Chajja over window C2-C3 · ground floor', severity: 'medium' }),
  finding(2, 'cannot_judge', { kind: 'guardrail', label: 'Edge guardrail C1-C2 · second floor slab', elementId: 'GRD-S1-C1-C2', confidence: 0.5, severity: 'medium', why: 'Edge protection keeps people from falling off the working slab. The photo did not show it clearly enough to judge.', reference: 'IS 4912:1978 (floor and wall openings, railings and toe boards); BOCW Central Rules, 1998' }),
  finding(5, 'cannot_judge', { label: 'Column A1 · first floor', confidence: 0.51, severity: 'medium' }),
  finding(6, 'cannot_judge', { label: 'Column B1 · first floor', confidence: 0.52, severity: 'medium' }),
  finding(7, 'cannot_judge', { label: 'Column B1 · second floor', confidence: 0.53, severity: 'medium' }),
  finding(29, 'cannot_judge', { kind: 'beam', label: 'Beam A1-B1 · first floor level', confidence: 0.54, severity: 'medium' }),
  ...passes(200, 67),
];
