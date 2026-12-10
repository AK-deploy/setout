import type { Pin } from '../words';

/**
 * The words and selectors of the model page (`/model/:project`, model.e2e.ts), read from the finished `web/src/ui/Viewer.tsx`,
 * `ModelView.tsx`, `setup/FloorStaff.tsx`, `setup/ModelTools.tsx`, `setup/ScheduleEntry.tsx`, `setup/AskRow.tsx`, `setup/element.ts`
 * and `draw/section.ts`. The page says nothing about itself: no caption, no hint, no sentence about the last check. What is
 * pinned is the names a screen reader hears (the model, the staff's floors, the rail's keys, the section, the two symbols, the
 * ruled rows, the question field) and the words of the ruled rows.
 *
 * Where the task as first written differed, the code is followed: the staff's floor name is built from two parts in
 * `FloorStaff.tsx` (`{floor}, level {level}`), so it is pinned with its two blanks and the floor words come from `groundFloor`,
 * `firstFloor` and `secondFloor`; the plate of the entry leads to the page of the check (`paths.check`), not to a finding.
 */

export const W = {
  /** The staff's last cell, a word, not a floor. */
  all: { en: 'All', hi: 'सब', in: 'web/src/ui/setup/FloorStaff.tsx' },
  /** The name of a floor's cell on the staff: the floor in a capital, then its level in the one format ("Second floor, level +6.450"). */
  floorName: { en: '{floor}, level {level}', hi: '{floor}, लेवल {level}', in: 'web/src/ui/setup/FloorStaff.tsx' },

  /** The names of the four keys of the rail. */
  turnLeft: { en: 'Turn left', hi: 'बाएँ घुमाएँ', in: 'web/src/ui/setup/ModelTools.tsx' },
  turnRight: { en: 'Turn right', hi: 'दाएँ घुमाएँ', in: 'web/src/ui/setup/ModelTools.tsx' },
  zoomIn: { en: 'Zoom in', hi: 'ज़ूम बढ़ाएँ', in: 'web/src/ui/setup/ModelTools.tsx' },
  zoomOut: { en: 'Zoom out', hi: 'ज़ूम घटाएँ', in: 'web/src/ui/setup/ModelTools.tsx' },

  /** The model's own name for a screen reader, and the name of the sheet (its hidden heading is "3D model, <project>"). */
  viewName: { en: 'Design model. Arrow keys step through the parts.', hi: 'डिज़ाइन मॉडल। तीर के बटन से हिस्से बदलें।', in: 'web/src/ui/Viewer.tsx' },
  modelTitle: { en: '3D model', hi: '3D मॉडल', in: 'web/src/ui/Viewer.tsx' },

  /** The question field's name; it has no placeholder. */
  askField: { en: 'Ask about this part', hi: 'इस हिस्से के बारे में पूछें', in: 'web/src/ui/setup/AskRow.tsx' },

  /** The section of a column, named by its two sides ("Section, 230 by 450 mm, eight bars"); the bars follow in the name. */
  section: { en: 'Section, {a} by {b} mm', hi: 'सेक्शन, {a} × {b} mm', in: 'web/src/ui/draw/section.ts' },
  /** The pass of the last check on a part: the word beside its plate. */
  seenBuilt: { en: 'Seen built', hi: 'बना दिखा', in: 'shared/words.ts' },

  /** The name and the place of a part: the kind word, and the three floors the sample building has. */
  kindColumn: { en: 'Column', hi: 'कॉलम', in: 'shared/words.ts' },
  groundFloor: { en: 'ground floor', hi: 'भूतल', in: 'shared/words.ts' },
  firstFloor: { en: 'first floor', hi: 'पहली मंज़िल', in: 'shared/words.ts' },
  secondFloor: { en: 'second floor', hi: 'दूसरी मंज़िल', in: 'shared/words.ts' },

  /** The labels of the entry: two symbols (the grades) and the ruled rows of a column (the size is the section, the level is in the tag). */
  propConcrete: { en: 'Concrete', hi: 'कंक्रीट', in: 'web/src/ui/setup/element.ts' },
  propSteel: { en: 'Steel', hi: 'स्टील', in: 'web/src/ui/setup/element.ts' },
  propMainBars: { en: 'Main bars', hi: 'मुख्य सरिया', in: 'web/src/ui/setup/element.ts' },
  propTies: { en: 'Ties', hi: 'टाई', in: 'web/src/ui/setup/element.ts' },
  propClearCover: { en: 'Clear cover', hi: 'कवर', in: 'web/src/ui/setup/element.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The sheet of the model page, and the model on it: a focusable application with a name, and the canvas in it. */
  page: '.page.s5',
  view: '.mv-view',
  canvas: '.mv-canvas canvas',
  /** The layer over the model: its tag (the grid mark and the level of the sighted part) and the leader that runs out to the entry. */
  sight: 'svg.sg',
  sightMark: 'svg.sg .tg',
  sightLevel: 'svg.sg .tv',
  leader: 'svg.sg-leader',
  /** The schedule entry of the sighted part: its first line (the last check as a plate), the section, the rows. */
  entry: '.ent',
  entryLast: '.ent-last',
  entryLink: 'a.ent-plate',
  entrySeen: '.seen',
  entryValue: '.rows .val',
  entryLabel: '.rows .lab',
  section: 'svg.sec',
  /** The mark cell of the title block when the part has no plate: an empty cell. */
  noMark: '.tt-none',
  /** The question's field and its key, only while a model is connected. */
  askRow: 'label.ask',
  askKey: 'button.send',
  /** The parts of the model as buttons, out of sight until one has the focus; and the four keys of the rail. */
  partsList: '.plist',
  rail: '.tools',
} as const;
