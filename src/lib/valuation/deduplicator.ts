import type {
  ComparableListingItem,
  DocumentType,
  PropertyType,
  RepairLevel,
} from "@/types/valuation";

export interface DeduplicatableComparable {
  id: string;
  titleAz: string;
  citySlug: string;
  cityNameAz: string;
  districtSlug: string | null;
  districtNameAz: string | null;
  microDistrictSlug: string | null;
  microDistrictNameAz: string | null;
  propertyType: PropertyType;
  areaSqm: number;
  rooms: number;
  floor: number | null;
  totalFloors: number | null;
  repairLevel: RepairLevel;
  documentType: DocumentType;
  priceAzn: number;
  pricePerSqmAzn: number;
  sourcePortal: string;
  sourceUrl: string | null;
  similarityScore: number;
  skipClustering?: boolean;
}

export interface DeduplicationStats {
  rawCount: number;
  uniqueCount: number;
  mergedDuplicatesCount: number;
  rawMedianPricePerSqmAzn: number;
  dedupedMedianPricePerSqmAzn: number;
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Checks whether two comparable listings likely represent the exact same physical
 * apartment/house cross-posted by multiple brokers with slight variations in area,
 * floor, or asking price (broker markup).
 */
export function areLikelyBrokerDuplicates(
  a: DeduplicatableComparable,
  b: DeduplicatableComparable,
): boolean {
  if (a.citySlug !== b.citySlug) return false;
  if (a.propertyType !== b.propertyType) return false;

  if (a.districtSlug && b.districtSlug && a.districtSlug !== b.districtSlug) {
    return false;
  }
  if (
    a.microDistrictSlug &&
    b.microDistrictSlug &&
    a.microDistrictSlug !== b.microDistrictSlug
  ) {
    return false;
  }

  // Never collapse two listings with the exact same portal + identical price + different rooms unless same area
  const maxArea = Math.max(a.areaSqm, b.areaSqm);
  const minArea = Math.min(a.areaSqm, b.areaSqm);
  if (minArea <= 0) return false;
  const areaDiffRatio = (maxArea - minArea) / maxArea;
  if (areaDiffRatio > 0.12) return false;

  const roomDiff = Math.abs(a.rooms - b.rooms);
  if (roomDiff > 1) return false;
  if (roomDiff === 1 && areaDiffRatio > 0.06) return false;

  if (a.totalFloors && b.totalFloors) {
    if (Math.abs(a.totalFloors - b.totalFloors) > 2) return false;
  }
  if (a.floor !== null && b.floor !== null) {
    if (Math.abs(a.floor - b.floor) > 2) return false;
  }

  const minPrice = Math.min(a.priceAzn, b.priceAzn);
  const maxPrice = Math.max(a.priceAzn, b.priceAzn);
  if (minPrice <= 0) return false;
  if ((maxPrice - minPrice) / minPrice > 0.22) return false;

  // Require at least one concrete structural anchor match beyond generic district+area when roomDiff === 1
  if (
    roomDiff === 1 &&
    (a.floor === null || b.floor === null || Math.abs(a.floor - b.floor) > 1)
  ) {
    return false;
  }

  return true;
}

export function deduplicateBrokerListings(
  candidates: DeduplicatableComparable[],
): {
  items: ComparableListingItem[];
  stats: DeduplicationStats;
} {
  if (candidates.length === 0) {
    return {
      items: [],
      stats: {
        rawCount: 0,
        uniqueCount: 0,
        mergedDuplicatesCount: 0,
        rawMedianPricePerSqmAzn: 0,
        dedupedMedianPricePerSqmAzn: 0,
      },
    };
  }

  const rawMedianPricePerSqmAzn = medianOf(
    candidates.map((c) => Math.round(c.pricePerSqmAzn)),
  );

  // Order by similarityScore desc so the most relevant anchor starts each cluster
  const sorted = [...candidates].sort((a, b) => {
    if (b.similarityScore !== a.similarityScore) {
      return b.similarityScore - a.similarityScore;
    }
    return a.priceAzn - b.priceAzn;
  });

  const clusters: DeduplicatableComparable[][] = [];

  for (const cand of sorted) {
    if (cand.skipClustering) {
      clusters.push([cand]);
      continue;
    }
    let attached = false;
    for (const cluster of clusters) {
      const anchor = cluster[0];
      if (anchor.skipClustering) continue;
      if (!areLikelyBrokerDuplicates(anchor, cand)) continue;

      const clusterAreas = cluster.map((m) => m.areaSqm).concat(cand.areaSqm);
      const clusterPrices = cluster.map((m) => m.priceAzn).concat(cand.priceAzn);
      const areaDiameter =
        Math.max(...clusterAreas) / Math.max(1, Math.min(...clusterAreas));
      const priceDiameter =
        Math.max(...clusterPrices) / Math.max(1, Math.min(...clusterPrices));

      if (areaDiameter <= 1.15 && priceDiameter <= 1.25) {
        cluster.push(cand);
        attached = true;
        break;
      }
    }
    if (!attached) {
      clusters.push([cand]);
    }
  }

  const items: ComparableListingItem[] = clusters.map((cluster) => {
    // Select conservative owner/lowest-commission price in cluster while retaining max similarity
    const byPrice = [...cluster].sort((a, b) => a.priceAzn - b.priceAzn);
    const chosen = byPrice[0];
    const maxSimilarity = Math.max(...cluster.map((c) => c.similarityScore));
    const portals = Array.from(new Set(cluster.map((c) => c.sourcePortal)));
    const minPrice = Math.round(byPrice[0].priceAzn);
    const maxPrice = Math.round(byPrice[byPrice.length - 1].priceAzn);
    const spread = Math.max(0, maxPrice - minPrice);

    const item: ComparableListingItem = {
      id: chosen.id,
      titleAz: chosen.titleAz,
      cityNameAz: chosen.cityNameAz,
      districtNameAz: chosen.districtNameAz,
      microDistrictNameAz: chosen.microDistrictNameAz,
      propertyType: chosen.propertyType,
      areaSqm: chosen.areaSqm,
      rooms: chosen.rooms,
      floor: chosen.floor,
      totalFloors: chosen.totalFloors,
      repairLevel: chosen.repairLevel,
      documentType: chosen.documentType,
      priceAzn: Math.round(chosen.priceAzn),
      pricePerSqmAzn: Math.round(chosen.pricePerSqmAzn),
      sourcePortal: chosen.sourcePortal,
      sourceUrl: chosen.sourceUrl,
      similarityScore: maxSimilarity,
    };

    if (cluster.length > 1) {
      item.duplicateCount = cluster.length;
      item.duplicatePortals = portals;
      item.minClusterPriceAzn = minPrice;
      item.maxClusterPriceAzn = maxPrice;
      item.priceSpreadAzn = spread;
    }

    return item;
  });

  // Sort final deduplicated items by similarity desc, then conservative price asc
  items.sort((a, b) => {
    if (b.similarityScore !== a.similarityScore) {
      return b.similarityScore - a.similarityScore;
    }
    return a.priceAzn - b.priceAzn;
  });

  const dedupedMedianPricePerSqmAzn = medianOf(
    items.map((i) => i.pricePerSqmAzn),
  );

  return {
    items,
    stats: {
      rawCount: candidates.length,
      uniqueCount: items.length,
      mergedDuplicatesCount: candidates.length - items.length,
      rawMedianPricePerSqmAzn,
      dedupedMedianPricePerSqmAzn,
    },
  };
}
