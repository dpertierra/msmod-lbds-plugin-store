interface IssueLike {
  code: string;
  path: PropertyKey[];
  keys?: unknown;
}

export interface SafeParserLike<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: readonly IssueLike[] } };
  parse(input: unknown): T;
}

/**
 * Parses an index tolerating keys the installed schema does not know yet:
 * the live catalog regularly runs ahead of the published catalog-schema,
 * whose strict objects reject the whole index over one new field. Unknown
 * keys are dropped and parsing retried; any other validation error is
 * reported as-is.
 */
export function parseTolerant<T>(schema: SafeParserLike<T>, raw: unknown): T {
  let current: unknown = raw;
  for (let attempt = 0; attempt < 10; attempt++) {
    const result = schema.safeParse(current);
    if (result.success) {
      return result.data;
    }
    const dropped = dropUnrecognizedKeys(current, result.error.issues);
    if (dropped === null) {
      throw result.error;
    }
    current = dropped;
  }
  return schema.parse(current);
}

function dropUnrecognizedKeys(
  data: unknown,
  issues: readonly IssueLike[],
): unknown | null {
  const unknown = issues.filter(
    (issue) =>
      issue.code === "unrecognized_keys" && Array.isArray(issue.keys),
  );
  if (unknown.length === 0) {
    return null;
  }
  const copy: unknown = JSON.parse(JSON.stringify(data));
  for (const issue of unknown) {
    let target: unknown = copy;
    for (const segment of issue.path) {
      if (typeof target !== "object" || target === null) {
        target = null;
        break;
      }
      target = (target as Record<PropertyKey, unknown>)[segment];
    }
    if (typeof target !== "object" || target === null) {
      continue;
    }
    for (const key of issue.keys as unknown[]) {
      delete (target as Record<string, unknown>)[String(key)];
    }
  }
  return copy;
}
