import {
  ManualValuationWizard,
  type WizardInitialUser,
} from "@/components/valuation/ManualValuationWizard";
import { getOptionalSession } from "@/lib/auth/session";
import { isFeatureEnabled } from "@/lib/flags";

export const dynamic = "force-dynamic";

export default async function ManualValuationPage() {
  let initialUser: WizardInitialUser | null = null;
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

  let maintenanceActive = false;
  try {
    if (initialUser?.role !== "ADMIN") {
      maintenanceActive = await isFeatureEnabled("MAINTENANCE_MODE", false);
    }
  } catch {
    maintenanceActive = false;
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
          Əl ilə qiymətləndirmə (AZN)
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Əl ilə əmlak qiymətləndirilməsi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Bakı və regionlar üzrə lokasiya, texniki göstəricilər, interyer foto
          analizi və əşya amortizasiyasını daxil edərək şəffaf AZN bazar hesabatı
          və ipoteka/kirayə gəliri analizi əldə edin.
        </p>
      </div>

      <ManualValuationWizard initialUser={initialUser} />
    </div>
  );
}
