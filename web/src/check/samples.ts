import { DEMO_PROJECT_ID } from '../../../shared/demo';
import p1 from '../../../examples/photos/shanti-a-P1.jpg';
import p2 from '../../../examples/photos/shanti-a-P2.jpg';
import p3 from '../../../examples/photos/shanti-a-P3.jpg';
import p4 from '../../../examples/photos/shanti-a-P4.jpg';

/** The four sample views of the demo project: pictures drawn by code, held in the repository and served by the product itself. */
export const SAMPLE_VIEWS: readonly { projectId: string; anchorId: string; url: string }[] = [
  { projectId: DEMO_PROJECT_ID, anchorId: 'P1', url: p1 },
  { projectId: DEMO_PROJECT_ID, anchorId: 'P2', url: p2 },
  { projectId: DEMO_PROJECT_ID, anchorId: 'P3', url: p3 },
  { projectId: DEMO_PROJECT_ID, anchorId: 'P4', url: p4 },
];

/** The sample views that belong to this project; none for any other. */
export function sampleViews(projectId: string): readonly { projectId: string; anchorId: string; url: string }[] {
  return SAMPLE_VIEWS.filter((view) => view.projectId === projectId);
}

/**
 * A sample view's picture. A plain Error, not an ApiFailure: nothing was sent, so the page must not say that a check may still
 * finish. The sentence is the one web/src/lib/api.ts uses for a picture that cannot be loaded.
 */
export async function fetchPicture(url: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error('The picture could not be loaded.');
  }
  if (!response.ok) throw new Error('The picture could not be loaded.');
  return response.blob();
}
