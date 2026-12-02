import type { DemoListingPreset } from "@/lib/scraper/demoPresets";
import type {
  FurnitureCondition,
  FurnitureItemInput,
} from "@/types/valuation";

export interface BuildUrlValuationPayloadInput {
  listingUrl: string;
  pastedHtml: string;
  activeDemoPresetId: string | null;
  demoPreset?: DemoListingPreset;
  applyOverrides?: boolean;
  overrides?: Record<string, unknown>;
  isFurnished: boolean;
  quickFurnishedMode: boolean;
  quickFurnitureCondition: FurnitureCondition;
  furnitureItems: FurnitureItemInput[];
}

export function buildUrlValuationPayload(
  params: BuildUrlValuationPayloadInput,
): Record<string, unknown> {
  const trimmedUrl = params.listingUrl.trim();
  const trimmedPaste = params.pastedHtml.trim();
  const demoId =
    params.demoPreset?.id ??
    (params.applyOverrides ? params.activeDemoPresetId : null);

  const effectiveIsFurnished = params.demoPreset
    ? params.demoPreset.isFurnishedDefault
    : params.isFurnished;

  const payload: Record<string, unknown> = {
    isFurnished: effectiveIsFurnished,
    ...(effectiveIsFurnished
      ? {
          quickFurnishedMode: params.quickFurnishedMode,
          quickFurnitureCondition: params.quickFurnitureCondition,
          ...(!params.quickFurnishedMode && params.furnitureItems.length > 0
            ? { furnitureItems: params.furnitureItems }
            : {}),
        }
      : {}),
  };

  if (demoId) {
    payload.demoPresetId = demoId;
  } else if (trimmedPaste.length >= 10) {
    payload.pastedHtml = trimmedPaste;
    if (trimmedUrl) {
      payload.url = trimmedUrl;
    }
  } else if (trimmedUrl) {
    payload.url = trimmedUrl;
  }

  if (params.applyOverrides && params.overrides) {
    payload.overrides = params.overrides;
  }

  return payload;
}
