import { anchorLink } from '../../../../shared/qr/link';
import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import { FloorSheetDrawing } from './FloorSheetDrawing';
import { padDrawingOf } from './pad';

/** The floor sheet of a unit answer: the pad stood on, the unit, the aim, and where the unit is planned. Nothing when the check was not placed on a floor sheet. */
export function PadDrawing({
  check,
  project,
  label,
}: {
  check: Pick<UnitCheck, 'place' | 'unit' | 'outcome' | 'projectId'>;
  project: Project;
  /** what a sighted person learns from the drawing, in the page's language */
  label: string;
}) {
  const facts = padDrawingOf(check, project);
  if (!facts) return null;
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return <FloorSheetDrawing project={project} link={anchorLink(origin, project.id, facts.anchor.id)} band label={label} {...facts} />;
}
