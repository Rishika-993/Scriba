import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function middleware(request: NextRequest) {
  // Use lightweight auth; allow route handlers to enforce authorization.
  try {
    await getCurrentUser(request);
  } catch (e) {
    // ignore errors and continue
  }
  return NextResponse.next();
}
 
export const config = {
  runtime: "nodejs",
  matcher: ["/api/documents", "/api/annotations", "/api/upload", "/api/sse"],
};