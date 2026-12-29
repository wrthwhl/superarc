// Which page is open. It is in the address after the #, so that reloading, the Back button and links work.
// A browser never sends that part to a server, so a name in it stays between the people who have the link.

/** What a lead sends the person: who it is about, and the role and level the lead has set. */
export interface Invite {
  person: string;
  lead: string;
  profileId: string;
  levelId: string;
}

export type Route =
  | { page: "home" }
  | { page: "invite"; invite: Invite }
  /** `id` is the id of a saved record. */
  | { page: "start"; id: string }
  /** `now` is set right after finishing, and not when the page is opened again by its address or the Back button. */
  | { page: "finished"; id: string; now?: true }
  | { page: "mark"; id: string; skillId: string }
  /** Both views. `id` is either of the two assessments. Without a skill, it opens the first one. */
  | { page: "compare"; id: string; skillId?: string }
  /** Choosing the focus skills. The saved ones open by their own id, with "start". */
  | { page: "focus"; id: string };

export function addressOf(route: Route): string {
  switch (route.page) {
    case "home":
      return "#";
    case "invite": {
      const { person, lead, profileId, levelId } = route.invite;
      return `#${new URLSearchParams({ for: person, by: lead, role: profileId, level: levelId })}`;
    }
    case "start":
      return `#${route.id}`;
    case "finished":
      return `#${route.id}/finished`;
    case "mark":
      return `#${route.id}/mark/${route.skillId}`;
    case "compare":
      return `#${route.id}/compare${route.skillId ? `/${route.skillId}` : ""}`;
    case "focus":
      return `#${route.id}/focus`;
  }
}

export function routeOf(address: string): Route {
  const hash = address.replace(/^#/, "");
  const query = new URLSearchParams(hash);
  const [person, lead, profileId, levelId] = ["for", "by", "role", "level"].map((name) => query.get(name)?.trim());
  if (person && lead && profileId && levelId) return { page: "invite", invite: { person, lead, profileId, levelId } };
  const [id, page, skillId] = hash.split("/");
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return { page: "home" };
  if (page === "mark" && skillId) return { page: "mark", id, skillId };
  if (page === "compare") return { page, id, ...(skillId && { skillId }) };
  return page === "finished" || page === "focus" ? { page, id } : { page: "start", id };
}

export interface Go {
  /**
   * `replace` leaves the present page out of the history. `still` changes the page without a transition. `back` is for
   * the page that led here: it goes back there, so that the history does not hold it twice.
   */
  (route: Route, how?: { replace?: boolean; still?: boolean; back?: boolean }): void;
}
