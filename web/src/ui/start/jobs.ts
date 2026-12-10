import { DEMO_PROJECT_ID } from '../../../../shared/demo';
import { jobProject } from '../../../../shared/place/job';
import { PLANT_PROJECT_ID, SAMPLE_JOB } from '../../../../shared/place/sample';
import { SAMPLE_JOB_NAME, floorSheetPrint, isFloorSheet } from '../../../../shared/place/sheet';
import type { Anchor, Project } from '../../../../shared/types';
import { plain } from '../../../../shared/words';
import { getDemo } from '../../lib/project';
import { paths } from '../../lib/router';
import type { Two } from '../setup/two';
import { unitsPathFromApp } from '../unit/arrival';

let plant: Project | undefined;

/** The built-in plant building sample job, built in the browser as the server builds it. */
export function plantProject(): Project {
  plant ??= jobProject(SAMPLE_JOB);
  return plant;
}

/** A job the product carries itself; undefined for any other id. */
export function builtInJob(id: string): Project | undefined {
  return id === DEMO_PROJECT_ID ? getDemo() : id === PLANT_PROJECT_ID ? plantProject() : undefined;
}

/** The names of the two built-in jobs in Hindi (SPEC section 3, S1 returning). A project a person made keeps the name they gave it, in both languages. */
const NAMES_HI: Readonly<Record<string, { name: string; place?: string }>> = {
  [DEMO_PROJECT_ID]: { name: 'शांति रेज़िडेंसी ब्लॉक A', place: 'बाणेर, पुणे' },
  [PLANT_PROJECT_ID]: { name: SAMPLE_JOB_NAME.hi },
};

/** A job's name and place as a screen says them: the stored name with no middle dot; the Hindi of a built-in job. */
export function jobWords(project: Pick<Project, 'id' | 'name' | 'place'>, lang: 'en' | 'hi'): { name: string; place: string } {
  if (lang === 'hi' && Object.prototype.hasOwnProperty.call(NAMES_HI, project.id)) {
    const hi = NAMES_HI[project.id]!;
    return { name: hi.name, place: hi.place ?? project.place };
  }
  return { name: plain(project.name), place: project.place };
}

/** A floor sheet's place: its level or room as the data gives it, without the sheet's id in front, with the Hindi the sheet prints. */
export function floorPlace(project: Project, anchor: Anchor): readonly [string] | Two {
  const en = anchor.label.startsWith(`${anchor.id}, `) ? anchor.label.slice(anchor.id.length + 2) : anchor.label;
  const first = floorSheetPrint(project, anchor).captions[0];
  return first !== undefined && first.en === en ? [en, first.hi] : [en];
}

export type JobPlace = 'sheets' | 'units' | 'records';

export interface JobFacts {
  id: string;
  name: string;
  /** the second line: the room of its floor sheet, else the job's place; may be empty */
  sub: string;
  /** its first floor sheet, when it has one */
  floor?: Anchor;
  /** the id of the sheet its mark cell letters: the floor sheet, else its first sheet */
  mark?: string;
  /** where Check leads: the units page of its floor sheet; for the built-in block the virtual site; else the page of its first upright sheet; else its QR sheets */
  check: string;
  /** where its sheet on the board leads: the units page of its floor sheet, else its QR sheets */
  open: string;
  /** the places it has, in the order of the row */
  places: { key: JobPlace; to: string }[];
}

/** What the start page shows of a job. */
export function jobFacts(project: Project, lang: 'en' | 'hi'): JobFacts {
  const floor = project.anchors.find(isFloorSheet);
  const upright = project.anchors.find((a) => a.kind === 'upright');
  const words = jobWords(project, lang);
  const place = floor ? floorPlace(project, floor) : undefined;
  const sub = place ? (lang === 'hi' && place[1] !== undefined ? place[1] : place[0]) : words.place;
  const mark = floor?.id ?? upright?.id ?? project.anchors[0]?.id;
  const units = floor ? unitsPathFromApp(project.id, floor.id) : undefined;
  return {
    id: project.id,
    name: words.name,
    sub,
    ...(floor ? { floor } : {}),
    ...(mark !== undefined ? { mark } : {}),
    check: units ?? (project.id === DEMO_PROJECT_ID ? paths.site : upright ? paths.live(project.id, upright.id) : paths.sheets(project.id)),
    open: units ?? paths.sheets(project.id),
    places: [
      { key: 'sheets', to: paths.sheets(project.id) },
      ...(units ? [{ key: 'units' as const, to: units }] : []),
      ...(project.equipment ? [{ key: 'records' as const, to: paths.records(project.id) }] : []),
    ],
  };
}
