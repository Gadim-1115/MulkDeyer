import { NextResponse } from "next/server";
import { findOwnedValuation, toValuationDto } from "@/lib/account/valuation-access";
import { authErrorResponse, requireSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireSession(req);
    const { id } = await context.params;
    const row = await findOwnedValuation(id, session.userId);
    if (!row) {
      return NextResponse.json(
        { error: "Qiymətləndirmə tapılmadı", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    const dto = toValuationDto(row, { owner: true });
    const body = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        disclaimer:
          "Bu hesabat məlumatlandırma xarakterlidir və rəsmi ekspertiza rəyi əvəz etmir.",
        valuation: dto,
      },
      null,
      2,
    );

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mulkdeyer-hesabat-${row.id}.json"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    const resp = authErrorResponse(err);
    if (resp) return resp;
    throw err;
  }
}
