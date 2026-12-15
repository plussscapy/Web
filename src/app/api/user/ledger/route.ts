import { NextResponse, type NextRequest } from "next/server";
import { d1Query } from "@/lib/db/d1-client";
import { resolveUserSession, validateUserWrite } from "@/lib/db/user-session";
import { cleanBook } from "@/lib/ledger";

export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest) {
  const { account, userId, expired } = await resolveUserSession(request);
  if (!account) return reply({ expired }, 401);
  const [row] = await d1Query<{ book: string; revision: number }>(
    "SELECT book, revision FROM user_ledgers WHERE user_id = ?", [userId],
  );
  if (!row) return reply({ userId, revision: 0, book: null });
  try {
    const book = cleanBook(JSON.parse(row.book));
    return book ? reply({ userId, revision: row.revision, book }) : reply({}, 500);
  } catch {
    return reply({}, 500);
  }
}

export async function PUT(request: NextRequest) {
  const session = await resolveUserSession(request);
  if (!session.account) return reply({}, 401);
  const error = validateUserWrite(request, session);
  if (error) return error;
  if (request.headers.get("x-expected-user-id") !== session.userId) return reply({}, 409);
  const raw = await request.text();
  if (raw.length > 300000) return reply({}, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({}, 400);
  }
  const revision = body?.revision;
  const book = cleanBook(body?.book);
  if (!book || !Number.isSafeInteger(revision) || revision < 0) return reply({}, 400);
  const id = session.userId;
  const payload = JSON.stringify(book);
  const [saved] = await d1Query<{ revision: number }>(
    revision === 0
      ? `INSERT INTO user_ledgers(user_id, revision, book)
         SELECT ?, 1, ? WHERE EXISTS (SELECT 1 FROM user_identities WHERE user_id = ?)
         ON CONFLICT(user_id) DO NOTHING RETURNING revision`
      : `UPDATE user_ledgers SET book = ?, revision = revision + 1
         WHERE user_id = ? AND revision = ? RETURNING revision`,
    revision === 0 ? [id, payload, id] : [payload, id, revision],
  );
  return saved ? reply(saved) : reply({}, 409);
}
