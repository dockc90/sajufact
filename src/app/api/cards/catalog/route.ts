import { connection, NextRequest, NextResponse } from "next/server";
import {
  DALTO_CARD_API_VERSION,
  getDaltoCardApiRevision,
  getDaltoCardCatalog,
} from "@/lib/dalto-card-api-specs";

export async function GET(req: NextRequest) {
  await connection();

  const dateKst = req.nextUrl.searchParams.get("dateKst");
  const catalog = getDaltoCardCatalog(dateKst);

  return NextResponse.json(catalog, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=600",
      "X-Saju-Card-Version": DALTO_CARD_API_VERSION,
      "X-Saju-Card-Revision": getDaltoCardApiRevision(),
    },
  });
}
