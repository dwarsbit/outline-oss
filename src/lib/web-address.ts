/**
 * Outline's addresses in the browser, under where the app is served ("/outline/"): a new term at
 * /outline/projects and one term at /outline/projects/<id>.
 */
export function webAddresses(base: string) {
  /** A new term. */
  const list = `${base}projects`;

  /** One term. */
  const of = (id: string) => `${list}/${encodeURIComponent(id)}`;

  /** The term in an address, or null: on the list and anywhere else. */
  function idIn(path: string): string | null {
    if (!path.startsWith(`${list}/`)) return null;
    try {
      return (
        decodeURIComponent(path.slice(list.length + 1).split("/")[0] ?? "") || null
      );
    } catch {
      return null;
    }
  }

  /** The address to show in place of this one, or null when it is right: anything else is the list. */
  function better(path: string): string | null {
    return path === list || idIn(path) !== null ? null : list;
  }

  return { list, of, idIn, better };
}
