/** @param {string} query */
export function canSearchWrapped(query) {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(query);
}
