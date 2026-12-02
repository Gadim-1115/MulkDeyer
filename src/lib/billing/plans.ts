import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import type { PlanTier } from "@/lib/db/types";

export interface PublicPlanDto {
  id: string;
  code: PlanTier;
  nameAz: string;
  descriptionAz: string;
  monthlyPriceAzn: number;
  annualPriceAzn: number;
  priceAzn: number;
  monthlyCredits: number;
  maxPhotosPerValuation: number;
  allowUrlAnalysis: boolean;
  allowPdfCertificate: boolean;
  allowApiAccess: boolean;
  featuresAz: string[];
  sortOrder: number;
}

export async function listActivePlans(): Promise<PublicPlanDto[]> {
  await ensureSeeded();
  const db = await getDb();
  const t = getTables();

  const rows = await db
    .select()
    .from(t.subscriptionPlans)
    .where(eq(t.subscriptionPlans.isActive, true))
    .orderBy(asc(t.subscriptionPlans.sortOrder));

  return rows.map((p) => ({
    id: p.id,
    code: p.code,
    nameAz: p.nameAz,
    descriptionAz: p.descriptionAz,
    monthlyPriceAzn: p.monthlyPriceAzn,
    annualPriceAzn: p.annualPriceAzn,
    priceAzn: p.monthlyPriceAzn,
    monthlyCredits: p.monthlyCredits,
    maxPhotosPerValuation: p.maxPhotosPerValuation,
    allowUrlAnalysis: p.allowUrlAnalysis,
    allowPdfCertificate: p.allowPdfCertificate,
    allowApiAccess: p.allowApiAccess,
    featuresAz: Array.isArray(p.featuresAz) ? p.featuresAz : [],
    sortOrder: p.sortOrder,
  }));
}
