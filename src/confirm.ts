import { tr } from "./i18n.js";
import type { ModContext } from "./vendor/mod-api.js";

export interface ConfirmOptions {
  title: string;
  message: string;
  /** Label of the safe choice (shown as the primary button). */
  cancelLabel: string;
  /** Label of the destructive choice (shown as the red-tinted button). */
  confirmLabel: string;
}

/**
 * Confirmation on top of the editor's own confirm dialog. The labels are
 * swapped on purpose: the editor styles its confirm button as the primary
 * action and its cancel button as a softer danger, so the safe choice
 * takes the primary slot and the destructive one the red-tinted slot.
 * (A custom dialog here would hijack the single custom-dialog slot the
 * main store dialog is using.)
 *
 * Resolves true when the destructive choice was picked.
 */
export async function confirmDialog(
  ctx: ModContext,
  options: ConfirmOptions,
): Promise<boolean> {
  const keep = await ctx.ui.showConfirmDialog({
    title: options.title,
    message: options.message,
    confirmLabel: options.cancelLabel,
    cancelLabel: options.confirmLabel,
  });
  return !keep;
}

export function discardChangesConfirm(ctx: ModContext): Promise<boolean> {
  return confirmDialog(ctx, {
    title: tr("Discard the submission"),
    message: tr("If you leave, what you have filled in will be lost."),
    cancelLabel: tr("Keep editing"),
    confirmLabel: tr("Discard"),
  });
}
