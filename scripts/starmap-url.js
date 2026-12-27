export const MTU_ORIGIN = "https://mytravelleruniverse.net";

// The search of the rulebooks, on its own.
export const REFERENCE_VIEW = { view: "reference" };

// A slug is one path segment. Anything else could point the frame at another page.
export function isValidCampaignSlug(slug) {
  return typeof slug === "string" && /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/i.test(slug);
}

/**
 * The address of the starmap, or of one star, object or travel table from it (`view`, from parseStarmapView).
 * `windows` tells the page that this module opens stars and objects in windows of their own. `theme` is for the embedded
 * page only: MTU's own starmap has the theme that the user chose there.
 * `search` tells the embedded page that this module searches the rulebooks for it. `referee` tells it to ask this module for
 * the API key, to show what the referee may see. The key itself must never be in an address.
 */
export function buildStarmapUrl(campaignSlug, { embed = true, windows = false, view = null, theme = null, search = false, referee = false } = {}) {
  if (!isValidCampaignSlug(campaignSlug)) return null;

  // MTU's own page for this also searches the referee's rulebooks, for a referee who is signed in.
  if (!embed && view?.view === REFERENCE_VIEW.view) return `${MTU_ORIGIN}/c/${campaignSlug}/library/search`;

  // One star or object on its own is only served by the embedded page.
  const embedded = embed || !!view;
  const path = embedded ? "/starmap/embed" : "/starmap";
  const query = new URLSearchParams({ ...(windows && { windows: "1" }), ...(embedded && theme && { theme }), ...(embedded && search && { search: "host" }), ...(embedded && referee && { referee: "host" }), ...view }).toString();
  return `${MTU_ORIGIN}/c/${campaignSlug}${path}${query && `?${query}`}`;
}

/** The data of a message, if it is from the starmap in the given frame. */
export function readStarmapMessage(event, frameWindow) {
  const isFromFrame = !!frameWindow && event.source === frameWindow && event.origin === MTU_ORIGIN;
  return isFromFrame && event.data?.version === 1 ? event.data : null;
}

/** The star, object or travel table a message asks for, or null. Only checked values go into the address of the new window. */
export function parseStarmapView(data) {
  const { view, ref, x, y } = data ?? {};
  const refPattern = { star: /^[A-Z][a-z]?$/, object: /^[1-9]\d{0,15}$/, travel: /^system$/ };
  if (!Object.hasOwn(refPattern, view) || typeof ref !== "string" || !refPattern[view].test(ref)) return null;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return null;
  return { view, ref, x, y };
}

/** The id of the star system a message is about, or null. */
export function parseSystemId(data) {
  return Number.isSafeInteger(data?.systemId) && data.systemId > 0 ? data.systemId : null;
}
