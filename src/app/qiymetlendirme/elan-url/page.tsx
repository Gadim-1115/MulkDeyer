import { eq } from "drizzle-orm";
import type { WizardInitialUser } from "@/components/valuation/ManualValuationWizard";
import { UrlValuationWorkspace } from "@/components/valuation/UrlValuationWorkspace";
import { getOptionalSession } from "@/lib/auth/session";
import { getDb, getTables } from "@/lib/db";
import { ensureSeeded } from "@/lib/db/seed";
import { isFeatureEnabled } from "@/lib/flags";

export const dynamic = "force-dynamic";

export default async function UrlValuationPage() {
  let initialUser: WizardInitialUser | null = null;
  let urlScrapingEnabled = true;
  let maintenanceActive = false;

  try {
    const session = await getOptionalSession();
    if (session) {
      initialUser = {
        fullName: session.fullName,
        credits: session.credits,
        planTier: session.planTier,
        role: session.role,
      };
    }
  } catch {
    initialUser = null;
  }

  try {
    await ensureSeeded();
    if (initialUser?.role !== "ADMIN") {
      maintenanceActive = await isFeatureEnabled("MAINTENANCE_MODE", false);
    }
    const db = await getDb();
    const t = getTables();
    const [flag] = await db
      .select({ enabled: t.featureFlags.enabled })
      .from(t.featureFlags)
      .where(eq(t.featureFlags.key, "ENABLE_URL_SCRAPING"))
      .limit(1);
    if (flag) {
      urlScrapingEnabled = flag.enabled;
    }
  } catch {
    urlScrapingEnabled = true;
  }

  if (maintenanceActive) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 shadow-sm">
          <h1 className="text-xl font-extrabold">Texniki baxış aparılır</h1>
          <p className="mt-2 text-sm leading-relaxed">
            Sistem müvəqqəti olaraq təmir və yenilənmə rejimindədir. Zəhmət
            olmasa bir az sonra yenidən yoxlayın.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 max-w-3xl print:hidden">
        <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          Elan linki ilə təhlil (AZN)
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Elan linki və oxşar elanlar üzrə bazar təhlili
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          bina.az, tap.az, lalafo.az və digər əmlak elanlarının keçidini daxil
          edin (və ya mətnini yapışdırın). MülkDəyər elan qiymətini oxşar
          elanlar və rayon göstəriciləri ilə müqayisə edərək real bazar dəyərini
          hesablayır.
        </p>
      </div>

      <UrlValuationWorkspace
        initialUser={initialUser}
        urlScrapingEnabled={urlScrapingEnabled}
      />
    </div>
  );
}
