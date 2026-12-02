import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { UsersManager } from "@/components/admin/UsersManager";
import { requireAdminSessionForPage } from "@/lib/auth/admin-page-guard";
import { getDb, getTables } from "@/lib/db";
import { toUserDto } from "@/lib/security/sanitize";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "İstifadəçilər — Admin" };

export default async function AdminUsersPage() {
  const admin = await requireAdminSessionForPage();
  if (!admin) return null;

  const db = await getDb();
  const t = getTables();

  const rows = await db
    .select({
      id: t.users.id,
      email: t.users.email,
      fullName: t.users.fullName,
      phone: t.users.phone,
      preferredRegion: t.users.preferredRegion,
      role: t.users.role,
      planTier: t.users.planTier,
      credits: t.users.credits,
      isActive: t.users.isActive,
      createdAt: t.users.createdAt,
    })
    .from(t.users)
    .orderBy(desc(t.users.createdAt));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">İstifadəçilər və kredit idarəetməsi</h2>
        <p className="text-xs text-slate-500">
          Hesab statusu, rol təyini və əl ilə kredit balansının artırılması.
        </p>
      </div>
      <UsersManager initialUsers={rows.map(toUserDto)} currentAdminId={admin.userId} />
    </div>
  );
}
