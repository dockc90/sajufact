import { NextRequest, NextResponse } from "next/server";
import { getOrderedCatalogMenuIds } from "@/lib/catalog-popularity-db";

export async function GET(req: NextRequest) {
  const hasRefreshBust = Boolean(req.nextUrl.searchParams.get("r"));
  const snapshot = await getOrderedCatalogMenuIds({
    bypassCache: hasRefreshBust,
  });

  return NextResponse.json(
    {
      ok: true,
      orderedMenuIds: snapshot.orderedMenuIds,
      pinnedMenuIds: snapshot.pinnedMenuIds,
      popularMenuIds: snapshot.popularMenuIds,
      updatedAt: snapshot.updatedAt,
    },
    {
      headers: {
        "Cache-Control": hasRefreshBust
          ? "private, no-store"
          : "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
