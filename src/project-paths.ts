function normalize(path: string): string {
  return path.replaceAll("\\", "/");
}

function stripTrailingSlash(path: string): string {
  return path.replace(/\/+$/, "");
}

/**
 * Turns an absolute path chosen in the editor's file picker into a path
 * relative to the project root, or null when it is outside the project.
 */
export function toProjectPath(
  gameRoot: string,
  absolute: string,
): string | null {
  const normalizedRoot = stripTrailingSlash(normalize(gameRoot));
  const normalizedPath = normalize(absolute);
  if (normalizedRoot === "" || normalizedPath === "") {
    return null;
  }

  const windows = /^[A-Za-z]:/.test(normalizedRoot);
  const root = windows ? normalizedRoot.toLowerCase() : normalizedRoot;
  const path = windows ? normalizedPath.toLowerCase() : normalizedPath;

  if (!path.startsWith(`${root}/`)) {
    return null;
  }

  const relative = normalizedPath.slice(normalizedRoot.length + 1);
  return relative === "" ? null : relative;
}
