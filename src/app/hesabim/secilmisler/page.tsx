import type { Metadata } from "next";
import { and, desc, eq } from "drizzle-orm";
import { FavoritesList, type FavoriteListItem } from "@/components/account/FavoritesList";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getDb, getTables } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Seçilmişlər — MülkDəyər" };

export default async function FavoritesPage() {
  const session = await requirePageSession("/hesabim/secilmisler");
  const db = await getDb();
  const t = getTables();

  const rows = await db
    .select({
      id: t.favorites.id,
      valuationId: t.favorites.valuationId,
      note: t.favorites.note,
      createdAt: t.favorites.createdAt,
      cityNameAz: t.valuations.cityNameAz,
      districtNameAz: t.valuations.districtNameAz,
      microDistrictNameAz: t.valuations.microDistrictNameAz,
      propertyType: t.valuations.propertyType,
      areaSqm: t.valuations.areaSqm,
      rooms: t.valuations.rooms,
      estimatedPriceAzn: t.valuations.estimatedPriceAzn,
    })
    .from(t.favorites)
    .innerJoin(t.valuations, eq(t.favorites.valuationId, t.valuations.id))
    .where(and(eq(t.favorites.userId, session.userId), eq(t.valuations.userId, session.userId)))
    .orderBy(desc(t.favorites.createdAt));

  const items: FavoriteListItem[] = rows.map((r) => ({
    id: r.id,
    valuationId: r.valuationId,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    cityNameAz: r.cityNameAz,
    districtNameAz: r.districtNameAz,
    microDistrictNameAz: r.microDistrictNameAz,
    propertyType: r.propertyType,
    areaSqm: r.areaSqm,
    rooms: r.rooms,
    estimatedPriceAzn: r.estimatedPriceAzn,
  }));

  return <FavoritesList initialItems={items} />;
}
