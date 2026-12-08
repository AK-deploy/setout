import { DEMO_SPEC } from '../demo.js';
import type { Pad, Room, Unit } from '../equipment.js';
import type { BuyerRecords } from '../records.js';
import type { JobFile, TableBox } from './job.js';

/** The id of the built-in plant building sample job. */
export const PLANT_PROJECT_ID = 'plant-sample';

const ALL_BAYS = ['A1-B2', 'A2-B3', 'A3-B4', 'B1-C2', 'B2-C3', 'B3-C4'];

const rooms: Room[] = [
  { name: 'Level 1 plant room', nameHi: 'लेवल 1 प्लांट रूम', level: 1, bays: ALL_BAYS },
  { name: 'Level 3 plant room', nameHi: 'लेवल 3 प्लांट रूम', level: 3, bays: ALL_BAYS },
  { name: 'Level 4 plant room', nameHi: 'लेवल 4 प्लांट रूम', level: 4, bays: ALL_BAYS },
];

/** Each pad is its unit's footprint plus 0.3 m all round. There is no P-6: the story has none. */
const pads: Pad[] = [
  { id: 'P-1', level: 3, x: 3.45, z: 5.85, sizeX: 5.1, sizeZ: 2.1, height: 0.15 },
  { id: 'P-2', level: 4, x: 3.45, z: 5.85, sizeX: 5.1, sizeZ: 2.1, height: 0.15 },
  { id: 'P-3', level: 3, x: 3.45, z: 2.8, sizeX: 5.7, sizeZ: 2.8, height: 0.15 },
  { id: 'P-4', level: 3, x: 10.0, z: 2.25, sizeX: 3.6, sizeZ: 2.4, height: 0.15 },
  { id: 'P-5', level: 4, x: 10.0, z: 2.25, sizeX: 3.6, sizeZ: 2.4, height: 0.15 },
  { id: 'P-7', level: 1, x: 10.0, z: 2.25, sizeX: 3.0, sizeZ: 2.2, height: 0.15 },
];

/** TX-01 has no `what`: the story does not say what it is. No unit carries a submittal or an activity id. */
const units: Unit[] = [
  { tag: 'CH-01', what: 'chiller', whatHi: 'चिलर', model: 'WC-350-A', length: 4.5, width: 1.5, height: 2.0, pad: 'P-1', orderLine: 'PO 1045 line 2', delivery: 'D-013' },
  { tag: 'CH-02', what: 'chiller', whatHi: 'चिलर', model: 'WC-350-A', length: 4.5, width: 1.5, height: 2.0, pad: 'P-2', orderLine: 'PO 1045 line 3', delivery: 'D-014' },
  { tag: 'G-01', what: 'generator', whatHi: 'जनरेटर', model: 'DG-500-B', length: 5.1, width: 2.2, height: 2.4, pad: 'P-3', orderLine: 'PO 1052 line 1', delivery: 'D-017' },
  { tag: 'AH-01', what: 'air handling unit', whatHi: 'एयर हैंडलिंग यूनिट', model: 'AH-120-C', length: 3.0, width: 1.8, height: 1.8, pad: 'P-4', orderLine: 'PO 1061 line 1', delivery: 'D-019' },
  { tag: 'AH-02', what: 'air handling unit', whatHi: 'एयर हैंडलिंग यूनिट', model: 'AH-120-C', length: 3.0, width: 1.8, height: 1.8, pad: 'P-5', orderLine: 'PO 1061 line 2', delivery: 'D-020' },
  { tag: 'TX-01', model: 'TX-630-D', length: 2.4, width: 1.6, height: 2.2, pad: 'P-7', orderLine: 'PO 1088 line 1', delivery: 'D-025' },
];

/** No site_readiness, no delivery status, no submittal number and no activity id: the story gives none. */
const records: BuyerRecords = {
  sample: true,
  purchase_orders: [
    {
      number: 'PO 1045',
      lines: [
        { line: 2, item: 'chiller', equipment_tag: 'CH-01', model: 'WC-350-A', serial: 'K24-07729' },
        { line: 3, item: 'chiller', equipment_tag: 'CH-02', model: 'WC-350-A', serial: 'K24-07731' },
      ],
    },
    { number: 'PO 1052', lines: [{ line: 1, item: 'generator', equipment_tag: 'G-01', model: 'DG-500-B', serial: 'G24-01187' }] },
    {
      number: 'PO 1061',
      lines: [
        { line: 1, item: 'air handling unit', equipment_tag: 'AH-01', model: 'AH-120-C', serial: 'A24-00412' },
        { line: 2, item: 'air handling unit', equipment_tag: 'AH-02', model: 'AH-120-C', serial: 'A24-00415' },
      ],
    },
    { number: 'PO 1088', lines: [{ line: 1, equipment_tag: 'TX-01', model: 'TX-630-D', serial: 'T24-00093' }] },
  ],
  submittals: [
    { equipment_tag: 'CH-01', approval_status: 'approved', revision: 'B' },
    { equipment_tag: 'CH-02', approval_status: 'approved', revision: 'B', required_on_job: '2026-12-14' },
    { equipment_tag: 'G-01', approval_status: 'approved', revision: 'A' },
    { equipment_tag: 'AH-01', approval_status: 'approved', revision: 'A' },
  ],
  deliveries: [
    { id: 'D-013', purchase_order: 'PO 1045', line: 2, date: '2026-12-12', dropoff_location: { pad: 'P-1', level: 3 } },
    { id: 'D-014', purchase_order: 'PO 1045', line: 3, date: '2026-12-14', dropoff_location: { pad: 'P-2', level: 4 } },
    { id: 'D-017', purchase_order: 'PO 1052', line: 1, date: '2026-12-16', dropoff_location: { pad: 'P-3', level: 3 } },
    { id: 'D-019', purchase_order: 'PO 1061', line: 1, date: '2026-12-18', dropoff_location: { pad: 'P-4', level: 3 } },
    { id: 'D-020', purchase_order: 'PO 1061', line: 2, date: '2026-12-20', dropoff_location: { pad: 'P-5', level: 4 } },
    { id: 'D-025', purchase_order: 'PO 1088', line: 1, date: '2026-12-22', dropoff_location: { pad: 'P-7', level: 1 } },
  ],
  p6_activities: [
    { name: 'Set chillers, Level 3', date: '2026-12-12', equipment_tags: ['CH-01'] },
    { name: 'Set chillers, Level 4', date: '2026-12-14', equipment_tags: ['CH-02'] },
    { name: 'Set generator, Level 3', date: '2026-12-16', equipment_tags: ['G-01'] },
    { name: 'Set air handling unit, Level 3', date: '2026-12-18', equipment_tags: ['AH-01'] },
  ],
};

/** The seven boxes of the finale table, sizes and plates from the story. */
const tableBoxes: TableBox[] = [
  { label: 'CH-01', unit: 'CH-01', size: [4.5, 1.5, 2.0], plate: ['WC-350-A', 'K24-07729'], why: 'planned here, pad P-1' },
  { label: 'CH-02', unit: 'CH-02', size: [4.5, 1.5, 2.0], plate: ['WC-350-A', 'K24-07731'], why: 'the twin: planned on Level 4, the headline case' },
  { label: 'G-01', unit: 'G-01', size: [5.1, 2.2, 2.4], plate: ['DG-500-B', 'G24-01187'], why: 'planned here, pad P-3' },
  { label: 'AH-01', unit: 'AH-01', size: [3.0, 1.8, 1.8], plate: ['AH-120-C', 'A24-00412'], why: 'planned here, pad P-4' },
  { label: 'AH-02', unit: 'AH-02', size: [3.0, 1.8, 1.8], plate: ['AH-120-C', 'A24-00415'], why: 'planned on Level 4, pad P-5' },
  { label: 'TX-01', unit: 'TX-01', size: [2.4, 1.6, 2.2], plate: ['TX-630-D', 'T24-00093'], why: 'planned on Level 1, pad P-7' },
  { label: 'No order', size: [4.5, 1.5, 2.0], plate: ['WC-350-B', 'K24-09914'], why: 'on no order: the model differs from WC-350-A at the last character' },
];

/** What a box measures on the table at 1:50, millimetres: each real size times 20. */
export function boxOnTableMm(box: TableBox): [number, number, number] {
  return [box.size[0] * 20, box.size[1] * 20, box.size[2] * 20].map((v) => Math.round(v * 1000) / 1000) as [number, number, number];
}

/**
 * The sample job: a plant building of 12 by 9 m (240 by 180 mm at 1:50), ground plus four storeys.
 * Column, beam, slab and schedule strings are the demo block's own. Floor levels are 0.45, 4.95,
 * 9.45, 13.95, 18.45 and 22.95 m. Every figure is sample data.
 */
export const SAMPLE_JOB: JobFile = {
  sample: true,
  id: PLANT_PROJECT_ID,
  name: 'Plant building, sample job',
  place: '',
  spec: {
    ...DEMO_SPEC,
    baysX: [4, 4, 4],
    baysZ: [4.5, 4.5],
    storeyHeights: [4.5, 4.5, 4.5, 4.5, 4.5],
    stage: { castStoreys: 5, columnsAbove: false, brickworkStoreys: 0, edgeProtection: false, scaffold: 'none', proppedBays: [] },
  },
  floorSheets: [{ level: 3, codeX: 10.0, codeZ: 6.75 }],
  equipment: { rooms, pads, units },
  records,
  tableBoxes,
};
