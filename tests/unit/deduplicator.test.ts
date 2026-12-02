import { describe, expect, it } from "vitest";
import { deduplicateBrokerListings } from "@/lib/valuation/deduplicator";

describe("Cross-portal broker duplicate clustering (deduplicator)", () => {
  it("clusters same apartment posted by multiple brokers with varying area, floor, and price markup", () => {
    const candidates = [
      // Cluster 1: 4 broker listings of the same Yasamal 2-room ~75 m² apartment (160k..179k)
      {
        id: "c1",
        titleAz: "2 otaqlı yeni tikili, 75 m², Yasamal",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: "insaatcilar",
        microDistrictNameAz: "İnşaatçılar m.",
        propertyType: "yeni_tikili" as const,
        areaSqm: 75,
        rooms: 2,
        floor: 8,
        totalFloors: 16,
        repairLevel: "yaxsi" as const,
        documentType: "cixaris" as const,
        priceAzn: 168_000,
        pricePerSqmAzn: 2240,
        sourcePortal: "bina.az",
        sourceUrl: null,
        similarityScore: 92,
      },
      {
        id: "c2",
        titleAz: "2 otaqlı yeni tikili, 77 m², Yasamal (Makler A)",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: "insaatcilar",
        microDistrictNameAz: "İnşaatçılar m.",
        propertyType: "yeni_tikili" as const,
        areaSqm: 77,
        rooms: 2,
        floor: 7,
        totalFloors: 16,
        repairLevel: "yaxsi" as const,
        documentType: "cixaris" as const,
        priceAzn: 179_000,
        pricePerSqmAzn: 2325,
        sourcePortal: "yeniemlak.az",
        sourceUrl: null,
        similarityScore: 90,
      },
      {
        id: "c3",
        titleAz: "2 otaqlı yeni tikili, 72 m², Yasamal (Makler B)",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: "insaatcilar",
        microDistrictNameAz: "İnşaatçılar m.",
        propertyType: "yeni_tikili" as const,
        areaSqm: 72,
        rooms: 2,
        floor: 8,
        totalFloors: 16,
        repairLevel: "yaxsi" as const,
        documentType: "cixaris" as const,
        priceAzn: 160_000,
        pricePerSqmAzn: 2222,
        sourcePortal: "ev10.az",
        sourceUrl: null,
        similarityScore: 89,
      },
      {
        id: "c4",
        titleAz: "2 otaqlı yeni tikili, 75 m², Yasamal (Makler C)",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: "insaatcilar",
        microDistrictNameAz: "İnşaatçılar m.",
        propertyType: "yeni_tikili" as const,
        areaSqm: 75,
        rooms: 2,
        floor: 9,
        totalFloors: 16,
        repairLevel: "yaxsi" as const,
        documentType: "cixaris" as const,
        priceAzn: 175_000,
        pricePerSqmAzn: 2333,
        sourcePortal: "kub.az",
        sourceUrl: null,
        similarityScore: 91,
      },
      // Distinct Property 2: 3-room 105 m² on floor 14/18
      {
        id: "d1",
        titleAz: "3 otaqlı yeni tikili, 105 m², Yasamal",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: "elmler-akademiyasi",
        microDistrictNameAz: "Elmlər Akademiyası m.",
        propertyType: "yeni_tikili" as const,
        areaSqm: 105,
        rooms: 3,
        floor: 14,
        totalFloors: 18,
        repairLevel: "orta" as const,
        documentType: "cixaris" as const,
        priceAzn: 245_000,
        pricePerSqmAzn: 2333,
        sourcePortal: "tikili.az",
        sourceUrl: null,
        similarityScore: 78,
      },
    ];

    const res = deduplicateBrokerListings(candidates);

    expect(res.stats.rawCount).toBe(5);
    expect(res.stats.uniqueCount).toBe(2);
    expect(res.stats.mergedDuplicatesCount).toBe(3);

    const primaryCluster = res.items.find((i) => i.id === "c3");
    expect(primaryCluster).toBeDefined();
    expect(primaryCluster?.priceAzn).toBe(160_000); // conservative lowest cluster price chosen
    expect(primaryCluster?.duplicateCount).toBe(4);
    expect(primaryCluster?.duplicatePortals).toEqual(
      expect.arrayContaining(["bina.az", "yeniemlak.az", "ev10.az", "kub.az"]),
    );
    expect(primaryCluster?.priceSpreadAzn).toBe(19_000);
  });

  it("keeps distinct apartments on significantly different floors or districts separate", () => {
    const res = deduplicateBrokerListings([
      {
        id: "a1",
        titleAz: "2 otaqlı, 70 m², 2/16 mərtəbə",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: null,
        microDistrictNameAz: null,
        propertyType: "yeni_tikili",
        areaSqm: 70,
        rooms: 2,
        floor: 2,
        totalFloors: 16,
        repairLevel: "orta",
        documentType: "cixaris",
        priceAzn: 150_000,
        pricePerSqmAzn: 2143,
        sourcePortal: "bina.az",
        sourceUrl: null,
        similarityScore: 85,
      },
      {
        id: "a2",
        titleAz: "2 otaqlı, 70 m², 12/16 mərtəbə",
        citySlug: "baki",
        cityNameAz: "Bakı",
        districtSlug: "yasamal",
        districtNameAz: "Yasamal",
        microDistrictSlug: null,
        microDistrictNameAz: null,
        propertyType: "yeni_tikili",
        areaSqm: 70,
        rooms: 2,
        floor: 12,
        totalFloors: 16,
        repairLevel: "orta",
        documentType: "cixaris",
        priceAzn: 158_000,
        pricePerSqmAzn: 2257,
        sourcePortal: "kub.az",
        sourceUrl: null,
        similarityScore: 84,
      },
    ]);

    expect(res.stats.uniqueCount).toBe(2);
    expect(res.stats.mergedDuplicatesCount).toBe(0);
  });
});
