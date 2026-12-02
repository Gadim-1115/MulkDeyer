import "server-only";
import { eq } from "drizzle-orm";
import { getDb, getTables } from "@/lib/db";
import { toUserDto, type PublicUserDto } from "@/lib/security/sanitize";

export async function getUserDtoById(userId: string): Promise<PublicUserDto | null> {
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
    .where(eq(t.users.id, userId))
    .limit(1);
  return rows[0] ? toUserDto(rows[0]) : null;
}
