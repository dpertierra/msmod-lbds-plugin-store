import { AssetIndexSchema } from "@la-base-de-sky/catalog-schema";
import type { AssetIndex } from "@la-base-de-sky/catalog-schema";

import { tr } from "./i18n.js";
import { parseTolerant } from "./tolerant-parse.js";

export const ASSETS_URL = "https://recursos.labasedesky.es/assets.json";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function fetchAssetIndex(): Promise<AssetIndex> {
  const response = await fetch(ASSETS_URL, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const raw: unknown = await response.json();
  return parseAssetIndex(raw);
}

export function parseAssetIndex(raw: unknown): AssetIndex {
  return parseTolerant(AssetIndexSchema, raw);
}

export interface AssetSnapshot {
  index: AssetIndex | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

const EMPTY_SNAPSHOT: AssetSnapshot = {
  index: null,
  loading: false,
  loaded: false,
  error: null,
};

export class AssetStore {
  private state: AssetSnapshot = { ...EMPTY_SNAPSHOT };
  private readonly listeners = new Set<() => void>();
  private pending: Promise<void> | null = null;

  get snapshot(): AssetSnapshot {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  load(): Promise<void> {
    if (this.pending !== null) {
      return this.pending;
    }
    this.pending = this.runLoad().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async runLoad(): Promise<void> {
    this.update({ loading: true, error: null });
    try {
      const index = await fetchAssetIndex();
      this.update({
        index,
        loading: false,
        loaded: true,
        error: null,
      });
    } catch (error) {
      this.update({
        loading: false,
        loaded: true,
        error: tr("Could not load El Rincón de Kecleon: {error}", {
          error: errorMessage(error),
        }),
      });
    }
  }

  private update(patch: Partial<AssetSnapshot>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export function createAssetStore(): AssetStore {
  return new AssetStore();
}
