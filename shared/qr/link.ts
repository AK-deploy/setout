/** The link a printed sheet carries, and reading it back. */

export function anchorLink(origin: string, projectId: string, anchorId: string): string {
  return `${origin.replace(/\/+$/, '')}/a/${projectId}/${anchorId}`;
}

/**
 * The project and anchor a scanned code names, or undefined when it is not one of ours.
 * Only the path is read: a sheet printed for one address still works when the service moves.
 */
export function readAnchorLink(text: string): { projectId: string; anchorId: string } | undefined {
  let path: string;
  try {
    path = new URL(text).pathname;
  } catch {
    return undefined;
  }
  const m = /^\/a\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,32})\/?$/.exec(path);
  return m ? { projectId: m[1] as string, anchorId: m[2] as string } : undefined;
}
