import { assetRecordId, assetUpdateAvailable } from "@la-base-de-sky/catalog-core";
import type { Asset, InstallRecord } from "@la-base-de-sky/catalog-schema";

import { tr } from "./i18n.js";

export type AssetInstallAction = "install" | "update" | "reinstall" | "uninstall";

export interface AssetInstallView {
  state: "not-installed" | "installed" | "update";
  label: string;
  actions: { kind: AssetInstallAction; text: string }[];
}

export function findAssetRecord(
  records: readonly InstallRecord[],
  assetId: string,
): InstallRecord | null {
  const recordId = assetRecordId(assetId);
  return records.find((record) => record.id === recordId) ?? null;
}

export function assetInstallView(
  asset: Pick<Asset, "rev">,
  record: InstallRecord | null,
): AssetInstallView {
  if (record === null) {
    return {
      state: "not-installed",
      label: tr("Not in your project yet."),
      actions: [{ kind: "install", text: tr("Add to my project") }],
    };
  }
  if (assetUpdateAvailable(record, asset)) {
    return {
      state: "update",
      label: tr("You have revision {current}; there is a new one: {next}.", {
        current: record.tag,
        next: asset.rev,
      }),
      actions: [
        {
          kind: "update",
          text: tr("Update to revision {rev}", { rev: asset.rev }),
        },
        { kind: "uninstall", text: tr("Remove from project") },
      ],
    };
  }
  return {
    state: "installed",
    label: tr("Already in your project (revision {rev}).", {
      rev: record.tag,
    }),
    actions: [
      { kind: "reinstall", text: tr("Add again") },
      { kind: "uninstall", text: tr("Remove from project") },
    ],
  };
}

export function recordTarget(
  record: InstallRecord | null,
  asset: Pick<Asset, "dest" | "filename">,
): { dest: string; name: string } {
  const path = record?.files[0]?.path;
  if (path !== undefined) {
    const slash = path.lastIndexOf("/");
    if (slash > 0) {
      return { dest: path.slice(0, slash), name: path.slice(slash + 1) };
    }
  }
  return { dest: asset.dest, name: asset.filename };
}
