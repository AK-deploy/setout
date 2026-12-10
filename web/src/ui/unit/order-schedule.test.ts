import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { linkReport, orderLineId, type BuyerRecords } from '../../../../shared/records';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { REC, orderSchedule } from './recordData';
import type { ProjectRecordsResponse } from './unitApi';

vi.mock('../../lib/project', async (original) => {
  const real = await original<typeof import('../../lib/project')>();
  const { jobProject: plant } = await import('../../../../shared/place/job');
  const { SAMPLE_JOB: job } = await import('../../../../shared/place/sample');
  return { ...real, useProject: () => ({ state: 'ready', project: plant(job) }) };
});

const { RecordsPage } = await import('./Records');

function responseOf(records: BuyerRecords): ProjectRecordsResponse {
  return { projectId: SAMPLE_JOB.id, sample: true, source: 'examples/plant-building/job.json', records, report: linkReport(records, SAMPLE_JOB.equipment) };
}

const response = responseOf(SAMPLE_JOB.records);
const lines = SAMPLE_JOB.records.purchase_orders.flatMap((po) => po.lines.map((row) => ({ po, row })));

describe('orderSchedule', () => {
  it('one row an order line, in the order of the records', () => {
    const rows = orderSchedule(response);
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => r.id)).toEqual(lines.map(({ po, row }) => orderLineId(po.number, row.line)));
    expect(rows.map((r) => r.id)).toEqual(['PO 1045 line 2', 'PO 1045 line 3', 'PO 1052 line 1', 'PO 1061 line 1', 'PO 1061 line 2', 'PO 1088 line 1']);
  });

  it('what is linked', () => {
    const d013 = SAMPLE_JOB.records.deliveries.find((d) => d.id === 'D-013');
    expect(d013).toBeDefined();
    const row = orderSchedule(response).find((r) => r.id === 'PO 1045 line 2');
    expect(row).toMatchObject({
      order: 'PO 1045',
      line: 2,
      unit: 'CH-01',
      delivery: { id: 'D-013', day: d013?.date },
      submittal: { revision: 'B', status: 'approved', approved: true },
      activity: true,
    });
    expect(row?.delivery?.day).toBe('2026-12-12');
  });

  it('what is missing is absent, never filled in', () => {
    const { records } = SAMPLE_JOB;
    for (const row of orderSchedule(response)) {
      const unit = row.unit as string;
      expect(row.submittal !== undefined).toBe(records.submittals.some((s) => s.equipment_tag === unit));
      expect(row.activity).toBe(records.p6_activities.some((a) => a.equipment_tags.includes(unit)));
    }
    const noDeliveries = orderSchedule(responseOf({ ...records, deliveries: [] }));
    expect(noDeliveries).toHaveLength(6);
    for (const row of noDeliveries) expect('delivery' in row).toBe(false);

    const noTag = responseOf({
      ...records,
      purchase_orders: records.purchase_orders.map((po) => ({
        ...po,
        lines: po.lines.map((l) => {
          const { equipment_tag: _tag, ...rest } = l;
          return po.number === 'PO 1045' && l.line === 2 ? rest : l;
        }),
      })),
    });
    const row = orderSchedule(noTag).find((r) => r.id === 'PO 1045 line 2');
    expect(row).toBeDefined();
    expect('unit' in (row ?? {})).toBe(false);
    expect('submittal' in (row ?? {})).toBe(false);
    expect(row?.activity).toBe(false);
  });

  it("a submittal that is not approved says the buyer's word", () => {
    const records: BuyerRecords = {
      ...SAMPLE_JOB.records,
      submittals: SAMPLE_JOB.records.submittals.map((s) => (s.equipment_tag === 'CH-01' ? { ...s, approval_status: 'submitted' } : s)),
    };
    const row = orderSchedule(responseOf(records)).find((r) => r.unit === 'CH-01');
    expect(row?.submittal).toEqual({ revision: 'B', status: 'submitted', approved: false });
  });

  it('the heads have both languages', () => {
    expect(REC.order).toEqual({ en: 'Order', hi: 'ऑर्डर' });
    expect(REC.unit).toEqual({ en: 'Unit', hi: 'यूनिट' });
    expect(REC.delivery).toEqual({ en: 'Delivery', hi: 'डिलीवरी' });
    expect(REC.submittalHead).toEqual({ en: 'Submittal', hi: 'सबमिटल' });
    expect(REC.p6).toEqual({ en: 'P6', hi: 'P6' });
  });
});

function page(records: BuyerRecords = SAMPLE_JOB.records, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(RecordsPage, { projectId: SAMPLE_JOB.id, response: responseOf(records) }) }));
}

const count = (text: string, part: string) => text.split(part).length - 1;
const firstRow = (html: string) => html.slice(html.indexOf('<tbody><tr>'), html.indexOf('</tr>', html.indexOf('<tbody><tr>')));

describe('the page: one schedule', () => {
  const html = page();

  it('is one sheet with one hidden heading and one named table of five columns', () => {
    expect(html).toContain('<div class="page mx records">');
    expect(count(html, '<h1 class="sr">Records</h1>')).toBe(1);
    expect(count(html, '<h1')).toBe(1);
    expect(html).toContain('<table class="rec" aria-label="Records">');
    expect(count(html, '<col ')).toBe(5);
    expect(count(html, '<table')).toBe(1);
    for (const head of ['Order', 'Unit', 'Delivery', 'Submittal', 'P6']) expect(html).toContain(`<th scope="col">${head}</th>`);
    expect(count(html, '<th scope="col">')).toBe(5);
  });

  it('has six real rows and 14 empty ones', () => {
    expect(count(html, '<th scope="row">')).toBe(6);
    expect(count(html, '<tr class="gz" aria-hidden="true">')).toBe(14);
  });

  it('has no fold, no answer and no list', () => {
    expect(html).not.toContain('<details');
    expect(html).not.toContain('class="answer"');
  });
});

describe('a row as the design letters it', () => {
  it('the first row names the order line, the unit, the delivery, the submittal and the activity', () => {
    const row = firstRow(page());
    expect(row).toContain('<th scope="row"><span class="fig">PO 1045</span><span class="fig sub">line 2</span></th>');
    expect(row).toContain('CH-01');
    expect(row).toContain('<span class="fig">D-013</span><span class="fig sub">12 Dec</span>');
    expect(row).toMatch(/<span class="tag tag-sm">B<\/span>/);
    expect(row).toMatch(/<span class="ok" role="img" aria-label="yes">.*pg pg-tick/);
  });
});

describe('a missing record is a red-pen cross, in a tag or bare', () => {
  it('every delivery cell of a job with no deliveries holds an empty tag with the cross', () => {
    const html = page({ ...SAMPLE_JOB.records, deliveries: [] });
    const rows = html.slice(html.indexOf('<tbody>'), html.indexOf('<tr class="gz"')).split('<tr>').slice(1);
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      const cell = row.split('</td>')[1] ?? '';
      expect(cell).toContain('tag-none');
      expect(cell).toContain('aria-label="none"');
      expect(cell).toContain('pg pg-cross');
    }
    expect(html).not.toContain('No delivery');
  });

  it('a row with no activity ends in the bare cross', () => {
    const html = page();
    const rows = html.slice(html.indexOf('<tbody>'), html.indexOf('<tr class="gz"')).split('<tr>').slice(1);
    const bare = rows.filter((r) => r.includes('class="no" role="img" aria-label="none"'));
    expect(bare).toHaveLength(2);
    for (const row of bare) {
      expect(row.trimEnd().endsWith('</tr>')).toBe(true);
      expect(row).toMatch(/<td><span class="no" role="img" aria-label="none">.*pg pg-cross.*<\/span><\/td><\/tr>$/);
    }
  });

  it('leaves no cell of a real row blank', () => {
    for (const records of [SAMPLE_JOB.records, { ...SAMPLE_JOB.records, deliveries: [] }]) {
      const html = page(records);
      const real = html.slice(html.indexOf('<tbody>'), html.indexOf('<tr class="gz"'));
      expect(real).not.toContain('<td></td>');
    }
  });
});

describe("a submittal that is not approved shows the buyer's word", () => {
  it('the tag keeps its revision and the status word stands under it', () => {
    const records: BuyerRecords = {
      ...SAMPLE_JOB.records,
      submittals: SAMPLE_JOB.records.submittals.map((s) => (s.equipment_tag === 'CH-01' ? { ...s, approval_status: 'submitted' } : s)),
    };
    const row = firstRow(page(records));
    expect(row).toContain('<span class="tag tag-sm">B</span>');
    expect(row).toContain('<span class="rec-status" lang="en">submitted</span>');
    expect(firstRow(page())).not.toContain('rec-status');
  });
});

describe('the title block names the sheet, the job and the count', () => {
  it('says them once, with no action', () => {
    const html = page();
    expect(html).toContain('<p class="t1">Records</p><p class="t2">Plant building, sample job</p>');
    expect(html).toContain('<span class="m" role="img" aria-label="6 order lines">6</span>');
    expect(html).not.toContain('tb-act');
  });
});

describe('in Hindi', () => {
  it('the heads, the first row, the job, the mark and the title', () => {
    const html = page(SAMPLE_JOB.records, 'hi');
    for (const head of ['ऑर्डर', 'यूनिट', 'डिलीवरी', 'सबमिटल', 'P6']) expect(html).toContain(`<th scope="col">${head}</th>`);
    expect(firstRow(html)).toContain('लाइन 2');
    expect(firstRow(html)).toContain('12 दिसंबर');
    expect(html).toContain('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(html).toContain('aria-label="6 ऑर्डर लाइन"');
    expect(html).toContain('<p class="t1">रिकॉर्ड</p>');
  });
});

describe('nothing of the old page is said', () => {
  it('none of its sentences, its source line or its fold', () => {
    for (const lang of ['en', 'hi'] as const) {
      const html = page(SAMPLE_JOB.records, lang);
      for (const old of ['linked to a delivery', 'units with no planned pad', 'From examples', 'Show all', 'Order lines,']) expect(html).not.toContain(old);
    }
  });
});
