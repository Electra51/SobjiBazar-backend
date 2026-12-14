export const slugify = (value: string) => {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
};

export const createUniqueSlug = async (
  value: string,
  isTaken: (slug: string) => Promise<boolean>,
) => {
  const base = slugify(value) || "item";
  let candidate = base;
  let counter = 1;

  while (await isTaken(candidate)) {
    counter += 1;
    candidate = `${base}-${counter}`;
  }

  return candidate;
};
