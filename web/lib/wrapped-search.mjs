const minimumLength = 3;

export const wrappedSearchMinimumMessage = `Enter at least ${minimumLength} characters to search.`;

/** @param {string} query */
export function canSearchWrapped(query) {
  return Array.from(query.trim()).length >= minimumLength;
}
