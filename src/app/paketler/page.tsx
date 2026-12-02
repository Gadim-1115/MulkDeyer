import type { Metadata } from "next";
import Link from "next/link";
import { PlansMatrix } from "@/components/billing/PlansMatrix";
import { getOptionalSession } from "@/lib/auth/session";
import { listActivePlans } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Paketlər və tariflər — MülkDəyər",
};

export default async function PlansPage() {
  const [plans, session] = await Promise.all([
    listActivePlans(),
    getOptionalSession().catch(() => null),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            Şəffaf AZN tarifləri
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Paketlər və kredit planları
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Fərdi istifadəçilər, peşəkar rieltorlar və daşınmaz əmlak agentlikləri
            üçün AZN əsaslı aylıq və illik paketlər.
          </p>
        </div>

        {session ? (
          <Link
            href="/hesabim/balans"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Balansım ({session.credits} kredit)
          </Link>
        ) : null}
      </div>

      <PlansMatrix
        plans={plans}
        currentPlanTier={session?.planTier ?? null}
        isAuthenticated={Boolean(session)}
      />
    </div>
  );
}
