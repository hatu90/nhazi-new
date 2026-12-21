/** "Hà Nội" -> "ha:* & noi:*": accent-stripped prefix tokens for to_tsquery. Null when nothing searchable remains. */
export const toTsQuery = (q: string) => {
  const tokens = q
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return tokens.length ? tokens.map((t) => `${t}:*`).join(" & ") : null;
};
