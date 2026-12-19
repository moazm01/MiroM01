import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  const version = process.env.APP_VERSION || "dev";
  return NextResponse.json(
    { ok: true, service: "web", version },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "x-app-version": version,
      },
    },
  );
}
