// Keeps the owner's Google Calendar in step with the classes on the site.
// Called every minute by a scheduled database job. Each run:
//   1. copies queued class changes to the "Classes" calendar;
//   2. stores when the owner's personal calendar is busy (times only).
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   GOOGLE_SERVICE_ACCOUNT      the full JSON key of the service account
//   GOOGLE_CLASSES_CALENDAR_ID  the calendar the classes are written to
//   GOOGLE_BUSY_CALENDAR_IDS    comma-separated calendars that block bookings
//   CLASS_SYNC_SECRET           shared with the scheduled job
//
// JWT verification is off for this function: CLASS_SYNC_SECRET protects it.

import { createClient } from "npm:@supabase/supabase-js@2";

const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const BATCH_SIZE = 50;
// Students can book up to 56 days ahead.
const BUSY_DAYS = 57;
const REQUEST_TIMEOUT_MS = 8_000;
// Stop starting new items well before the next scheduled run.
const QUEUE_BUDGET_MS = 25_000;

interface ClassRow {
  id: string;
  student_id: string;
  starts_at: string;
  ends_at: string;
  topic: string;
  notes: string | null;
  status: "pending" | "confirmed" | "declined" | "cancelled";
  meeting_link: string | null;
}

function env(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`The secret ${name} is missing`);
  return value;
}

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

// --- Google ----------------------------------------------------------------

const base64Url = (data: Uint8Array) =>
  btoa(String.fromCharCode(...data))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** Its errors are logged and shown to admins, so they never quote the key. */
function readServiceAccount(): { client_email: string; private_key: string } {
  const json = env("GOOGLE_SERVICE_ACCOUNT");
  let account: { client_email?: string; private_key?: string } | null;
  try {
    account = JSON.parse(json);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT is not valid JSON");
  }
  if (!account?.client_email || !account.private_key) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT is not a service account key");
  }
  return { client_email: account.client_email, private_key: account.private_key };
}

async function getGoogleToken(): Promise<string> {
  const account = readServiceAccount();
  const encode = (value: unknown) => base64Url(new TextEncoder().encode(JSON.stringify(value)));
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/calendar",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;

  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (char) => char.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${base64Url(new Uint8Array(signature))}`,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Google sign-in failed (${response.status}): ${await response.text()}`);
  }
  return (await response.json()).access_token;
}

/** Calls the Calendar API. Statuses in `accept` are returned, not thrown. */
async function google(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  accept: number[] = [],
): Promise<Response> {
  const response = await fetch(`${CALENDAR_API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok && !accept.includes(response.status)) {
    throw new Error(`Google Calendar ${method} failed (${response.status}): ${await response.text()}`);
  }
  return response;
}

// Google shows descriptions as HTML; students' text must stay plain text.
const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function eventFor(row: ClassRow, studentName: string) {
  const isPending = row.status === "pending";
  return {
    summary: `${isPending ? "PENDING: " : ""}${row.topic} - ${studentName}`,
    description: [
      isPending ? "Accept or decline this request in the admin area of the site." : null,
      row.meeting_link ? `Meeting link: ${row.meeting_link}` : null,
      row.notes ? `Student's notes: ${escapeHtml(row.notes)}` : null,
    ].filter(Boolean).join("\n\n"),
    location: row.meeting_link ?? "",
    start: { dateTime: row.starts_at },
    end: { dateTime: row.ends_at },
    // Also brings back an event that was deleted by hand in Google.
    status: isPending ? "tentative" : "confirmed",
  };
}

// --- Sync ------------------------------------------------------------------

function createDatabase() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
type Database = ReturnType<typeof createDatabase>;

async function syncClass(db: Database, token: string, classId: string) {
  const { data, error } = await db
    .from("classes")
    .select("id, student_id, starts_at, ends_at, topic, notes, status, meeting_link")
    .eq("id", classId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as ClassRow | null;

  // The event id comes from the class id, so a repeated run can't duplicate it.
  const eventId = classId.replaceAll("-", "");
  const events = `/calendars/${encodeURIComponent(env("GOOGLE_CLASSES_CALENDAR_ID"))}/events`;

  if (!row || row.status === "declined" || row.status === "cancelled") {
    const response = await google(token, "DELETE", `${events}/${eventId}`, undefined, [404, 410]);
    if (response.status === 404) {
      // "Not found" also means "no access": make sure the calendar is reachable.
      await google(token, "GET", `${events}?maxResults=1`);
    }
    return;
  }

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("first_name, last_name, email")
    .eq("user_id", row.student_id)
    .limit(1)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  const event = eventFor(row, (name || profile?.email || "Student").slice(0, 100));

  const updated = await google(token, "PUT", `${events}/${eventId}`, event, [404]);
  if (updated.status === 404) {
    await google(token, "POST", events, { id: eventId, ...event });
  }
}

async function syncQueuedClasses(db: Database, token: string, deadline: number): Promise<string[]> {
  const { data: queue, error } = await db
    .from("class_google_queue")
    .select("class_id, changed_at, attempts")
    .order("attempts")
    .order("changed_at")
    .limit(BATCH_SIZE);
  if (error) throw new Error(error.message);

  const errors: string[] = [];
  for (const item of queue ?? []) {
    if (Date.now() > deadline) break; // the rest stays queued
    // Matching changed_at keeps an item queued if the class changed meanwhile.
    try {
      await syncClass(db, token, item.class_id);
      const { error: doneError } = await db
        .from("class_google_queue")
        .delete()
        .eq("class_id", item.class_id)
        .eq("changed_at", item.changed_at);
      if (doneError) throw new Error(doneError.message);
    } catch (cause) {
      const message = messageOf(cause);
      errors.push(message);
      await db
        .from("class_google_queue")
        .update({ attempts: item.attempts + 1, last_error: message })
        .eq("class_id", item.class_id)
        .eq("changed_at", item.changed_at);
    }
  }
  return errors;
}

async function syncBusyTimes(db: Database, token: string) {
  const ids = env("GOOGLE_BUSY_CALENDAR_IDS").split(",").map((id) => id.trim()).filter(Boolean);
  const now = Date.now();
  const response = await google(token, "POST", "/freeBusy", {
    timeMin: new Date(now).toISOString(),
    timeMax: new Date(now + BUSY_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    timeZone: "Europe/Amsterdam",
    items: ids.map((id) => ({ id })),
  });
  const { calendars } = await response.json();

  const busy: { starts_at: string; ends_at: string }[] = [];
  for (const id of ids) {
    const calendar = calendars?.[id];
    // Keep the last known busy times rather than opening them all up.
    if (!calendar || calendar.errors?.length) {
      const reason = calendar?.errors?.[0]?.reason ?? "no answer";
      throw new Error(`Could not read busy times of a personal calendar (${reason}). Is it shared?`);
    }
    for (const period of calendar.busy ?? []) {
      busy.push({ starts_at: period.start, ends_at: period.end });
    }
  }

  const { error } = await db.rpc("replace_google_busy_times", { _busy: busy });
  if (error) throw new Error(error.message);
}

Deno.serve(async (request) => {
  const secret = Deno.env.get("CLASS_SYNC_SECRET")?.trim();
  if (!secret || request.headers.get("x-sync-secret") !== secret) {
    return new Response("Not allowed", { status: 401 });
  }

  const startedAt = new Date().toISOString();
  const deadline = Date.now() + QUEUE_BUDGET_MS;
  const errors: string[] = [];
  let db: Database | undefined;
  try {
    db = createDatabase();
    const token = await getGoogleToken();
    // One part failing must not stop the other.
    try {
      errors.push(...await syncQueuedClasses(db, token, deadline));
    } catch (cause) {
      errors.push(messageOf(cause));
    }
    await syncBusyTimes(db, token);
  } catch (cause) {
    errors.push(messageOf(cause));
  }

  const lastError = errors[0] ?? null;
  if (lastError) console.error(errors.join("\n"));
  await db
    ?.from("google_sync_status")
    .update({
      last_run_at: startedAt,
      last_error: lastError,
      ...(lastError ? {} : { last_success_at: startedAt }),
    })
    .eq("id", true);

  return Response.json({ ok: !lastError }, { status: lastError ? 500 : 200 });
});
