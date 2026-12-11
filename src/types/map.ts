/**
 * Minimal stand-in for the editor's internal map types.
 *
 * `vendor/mod-api.ts` references `ConditionNode` from this module in an
 * optional event-page field. The mod never reads or writes that field, so the
 * type is kept opaque instead of vendoring the whole internal map model.
 */
export type ConditionNode = unknown;
