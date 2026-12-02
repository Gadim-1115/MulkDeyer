import type { Metadata } from "next";
import { ProfileForms } from "@/components/account/ProfileForms";
import { requirePageSession } from "@/lib/auth/page-guard";
import { getUserDtoById } from "@/lib/auth/users";
import { getCityOrRegionOptions } from "@/lib/valuation/geography";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profil — MülkDəyər" };

export default async function ProfilePage() {
  const session = await requirePageSession("/hesabim/profil");
  const user = await getUserDtoById(session.userId);
  if (!user) {
    return null;
  }

  const regionOptions = getCityOrRegionOptions().map((o) => ({
    value: o.slug,
    label: o.nameAz,
  }));

  return <ProfileForms user={user} regionOptions={regionOptions} />;
}
