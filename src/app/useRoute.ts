import { startTransition, useCallback, useLayoutEffect, useState } from "react";
import { addressOf, routeOf, type Go, type Route } from "./routes.ts";

/**
 * The first page is always the one the build wrote into the HTML file. The address counts right after that, before the
 * browser paints again.
 */
export function useRoute(): [Route, Go] {
  const [route, setRoute] = useState<Route>({ page: "home" });

  useLayoutEffect(() => {
    const read = () => setRoute(routeOf(location.hash));
    read();
    const onChange = () => startTransition(read);
    addEventListener("popstate", onChange);
    return () => removeEventListener("popstate", onChange);
  }, []);

  const go = useCallback<Go>((next, { replace, still } = {}) => {
    history[replace ? "replaceState" : "pushState"](null, "", addressOf(next));
    if (still) setRoute(next);
    else startTransition(() => setRoute(next));
  }, []);

  return [route, go];
}
