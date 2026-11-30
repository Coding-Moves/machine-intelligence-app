const UUID_SOURCE =
  "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const UUID_PATTERN = new RegExp(`^${UUID_SOURCE}$`, "i");
const IMAGE_EXTENSION_PATTERN = /\.(png|jpe?g)$/i;
const MAGAZINE_IMAGE_PATH_PATTERN = new RegExp(
  `^images/${UUID_SOURCE}\\.(?:png|jpe?g)$`,
  "i",
);

export function magazineImageFileName(
  storyId: string | null,
  storagePath: string,
) {
  if (!storyId || !UUID_PATTERN.test(storyId)) return null;
  const extension = IMAGE_EXTENSION_PATTERN.exec(storagePath)?.[1];
  if (!extension) return null;
  return `${storyId}.${extension.toLowerCase()}`;
}

export function isMagazineImagePath(path: string) {
  return MAGAZINE_IMAGE_PATH_PATTERN.test(path);
}
