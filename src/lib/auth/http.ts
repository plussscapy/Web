import "server-only";
import { NextResponse, type NextRequest } from "next/server";

export function authResponse(data: object, status = 200, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return NextResponse.json(data, { status, headers });
}

export function authError(code: string, error: string, status = 400, retryAfter?: number) {
  return authResponse({ error, code, ...(retryAfter && { retryAfter }) }, status, retryAfter);
}

export async function readAuthBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const body = new Uint8Array(4096);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > body.length) {
        await reader.cancel();
        return null;
      }
      body.set(value, size);
      size += value.byteLength;
    }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(body.subarray(0, size)));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
