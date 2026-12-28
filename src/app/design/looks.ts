// What the design adds to each mark of the catalogue's scale. Names and meanings always come from the catalogue.
// tokens.css and mark-control.css use the same ids. A test fails if the catalogue has a mark without a look.

/** By mark id: whether the behaviour was shown. */
export const shown = {
  "mark-1": false,
  "mark-2": false,
  "mark-3": true,
  "mark-4": true,
} as const;

export type MarkId = keyof typeof shown;

export function hasLook(id: string): id is MarkId {
  return Object.hasOwn(shown, id);
}
