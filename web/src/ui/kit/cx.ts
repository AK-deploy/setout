/** Joins the parts that are strings, in order, with a space. A false, null or undefined part is left out. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' ');
}
