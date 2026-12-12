import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ error: "deprecated: use Sign in with ChatGPT" }, { status: 410 });
}

export async function GET() {
  return NextResponse.json({ error: "deprecated: use Sign in with ChatGPT" }, { status: 410 });
}
