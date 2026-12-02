import { describe, expect, it } from "vitest";
import { DEMO_LISTING_PRESETS } from "@/lib/scraper/demoPresets";
import { urlValuationRequestSchema } from "@/lib/security/valuation-schemas";
import { buildUrlValuationPayload } from "@/lib/valuation/urlPayload";
import type { FurnitureItemInput } from "@/types/valuation";

const SAMPLE_FURNITURE: FurnitureItemInput[] = [
  {
    category: "metbex",
    nameAz: "Mətbəx mebeli",
    brandTier: "standart",
    condition: "yaxsi",
    ageYears: 2,
    quantity: 1,
  },
];

describe("buildUrlValuationPayload (Fix 3 — stale isFurnished on demo presets)", () => {
  it("omits furnitureItems and quick-mode fields when selecting an unfurnished demo preset even if state has isFurnished=true and furnitureItems", () => {
    const unfurnishedPreset = DEMO_LISTING_PRESETS.find(
      (p) => p.isFurnishedDefault === false,
    );
    expect(unfurnishedPreset).toBeDefined();

    const payload = buildUrlValuationPayload({
      listingUrl: "https://bina.az/items/123",
      pastedHtml: "",
      activeDemoPresetId: null,
      demoPreset: unfurnishedPreset,
      applyOverrides: false,
      isFurnished: true,
      quickFurnishedMode: false,
      quickFurnitureCondition: "yaxsi",
      furnitureItems: SAMPLE_FURNITURE,
    });

    expect(payload).toEqual({
      demoPresetId: unfurnishedPreset!.id,
      isFurnished: false,
    });
    expect(payload).not.toHaveProperty("furnitureItems");
    expect(payload).not.toHaveProperty("quickFurnishedMode");
    expect(payload).not.toHaveProperty("quickFurnitureCondition");

    const parsed = urlValuationRequestSchema.safeParse(payload);
    expect(parsed.success).toBe(true);
  });

  it("includes furnitureItems when isFurnished=true on standard URL/paste submission", () => {
    const payload = buildUrlValuationPayload({
      listingUrl: "https://bina.az/items/456",
      pastedHtml: "",
      activeDemoPresetId: null,
      applyOverrides: false,
      isFurnished: true,
      quickFurnishedMode: false,
      quickFurnitureCondition: "yaxsi",
      furnitureItems: SAMPLE_FURNITURE,
    });

    expect(payload.isFurnished).toBe(true);
    expect(payload.furnitureItems).toEqual(SAMPLE_FURNITURE);
    expect(urlValuationRequestSchema.safeParse(payload).success).toBe(true);
  });

  it("sets isFurnished=true when selecting a furnished demo preset even if prior state had isFurnished=false", () => {
    const furnishedPreset = DEMO_LISTING_PRESETS.find(
      (p) => p.isFurnishedDefault === true,
    );
    expect(furnishedPreset).toBeDefined();

    const payload = buildUrlValuationPayload({
      listingUrl: "",
      pastedHtml: "",
      activeDemoPresetId: null,
      demoPreset: furnishedPreset,
      applyOverrides: false,
      isFurnished: false,
      quickFurnishedMode: false,
      quickFurnitureCondition: "yaxsi",
      furnitureItems: [],
    });

    expect(payload.demoPresetId).toBe(furnishedPreset!.id);
    expect(payload.isFurnished).toBe(true);
    expect(urlValuationRequestSchema.safeParse(payload).success).toBe(true);
  });
});
