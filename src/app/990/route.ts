import { NextRequest, NextResponse } from "next/server";
import { buildShortBioRedirectUrl } from "@/lib/start-deeplink";

export function GET(req: NextRequest) {
  const dest = buildShortBioRedirectUrl("990", req.url);
  return NextResponse.redirect(dest ?? new URL("/", req.url), 307);
}
