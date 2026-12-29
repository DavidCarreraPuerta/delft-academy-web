// Sends the queued emails about classes, through Resend (resend.com).
// Called every minute by a scheduled database job.
//   To the owner:   a student requested or cancelled a class.
//   To the student: the owner accepted, declined or cancelled a class.
//
// Secrets (Supabase dashboard > Edge Functions > Secrets):
//   RESEND_API_KEY     the Resend key (permission to send is enough)
//   EMAIL_FROM         the sender, for example: Academy <classes@example.com>
//   OWNER_EMAIL        where the owner gets notifications and students' replies
//   SITE_URL           the address of the site, for example: https://example.com
//   CLASS_SYNC_SECRET  shared with the scheduled job (same as the Google sync)
//
// JWT verification is off for this function: CLASS_SYNC_SECRET protects it.

import { createClient } from "npm:@supabase/supabase-js@2";

const BATCH_SIZE = 20;
const REQUEST_TIMEOUT_MS = 8_000;
// Stop starting new emails well before the next scheduled run.
const QUEUE_BUDGET_MS = 35_000;
// Resend allows only a few requests per second.
const PAUSE_MS = 600;
const MAX_ATTEMPTS = 10;
const LONGEST_RETRY_MINUTES = 120;
// Older news is not sent. Resend also remembers idempotency keys for 24 hours.
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const OWNER_EMAILS_PER_STUDENT_PER_DAY = 10;

type Kind = "requested" | "cancelled_by_student" | "confirmed" | "declined" | "cancelled_by_admin";
const OWNER_KINDS: Kind[] = ["requested", "cancelled_by_student"];

interface QueuedEmail {
  id: string;
  class_id: string;
  kind: Kind;
  attempts: number;
  snapshot: {
    student_id: string;
    /** Null for a new request. */
    previous_status: string | null;
    topic: string;
    notes: string | null;
    starts_at: string;
    ends_at: string;
    meeting_link: string | null;
    reply: string | null;
  };
}

interface Student {
  address: string;
  firstName: string;
  fullName: string;
}

interface Email {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  html: string;
  text: string;
}

/** A problem with the service, not with one email: stop, without counting an attempt. */
class ServiceError extends Error {}

function env(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`The secret ${name} is missing`);
  return value;
}

function readSettings() {
  const siteUrl = env("SITE_URL").replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(siteUrl)) throw new Error("SITE_URL must start with https://");
  return {
    apiKey: env("RESEND_API_KEY"),
    from: env("EMAIL_FROM"),
    owner: env("OWNER_EMAIL"),
    siteUrl,
  };
}
type Settings = ReturnType<typeof readSettings>;

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

// --- Content ---------------------------------------------------------------

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** One line without control characters, cut to a maximum length. */
const oneLine = (text: string | null | undefined, maxLength: number) =>
  Array.from((text ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim()).slice(0, maxLength).join("");

function httpLink(link: string | null): string | null {
  try {
    const url = new URL(link ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** For example: Monday 11 January 2027, 16:00 - 17:00 (Delft time) */
function formatWhen(startsAt: string, endsAt: string): string {
  const timeZone = "Europe/Amsterdam";
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  return `${day.format(start).replace(",", "")}, ${time.format(start)} - ${time.format(end)} (Delft time)`;
}

interface Content {
  subject: string;
  greeting: string;
  intro: string;
  details: { label: string; value: string; isLink?: boolean }[];
  /** Longer text written by the student or the owner. */
  quote: { label: string; text: string } | null;
  action: { label: string; url: string };
  footer: string;
}

function contentFor(row: QueuedEmail, student: Student, siteUrl: string): Content {
  const { snapshot, kind } = row;
  const topic = oneLine(snapshot.topic, 120);
  const name = student.fullName || student.address;
  const details = [
    { label: "Topic", value: topic },
    { label: "When", value: formatWhen(snapshot.starts_at, snapshot.ends_at) },
  ];
  const quote = (label: string, text: string | null) =>
    text?.trim() ? { label, text: text.trim() } : null;

  if (kind === "requested" || kind === "cancelled_by_student") {
    const isRequest = kind === "requested";
    // Students choose their own profile name, so the address shows who it really is.
    const who = student.fullName ? `${student.fullName} (${student.address})` : student.address;
    return {
      subject: isRequest
        ? `New class request from ${name}: ${topic}`
        : `Class cancelled by ${name}: ${topic}`,
      greeting: "Hello,",
      intro: isRequest
        ? `${name} has requested a class. Please accept or decline it.`
        : `${name} has cancelled this class.`,
      details: [{ label: "Student", value: who }, ...details],
      quote: isRequest ? quote("Student's notes", snapshot.notes) : null,
      action: {
        label: isRequest ? "Answer this request" : "Open Manage classes",
        url: `${siteUrl}/admin/classes`,
      },
      footer: "Reply to this email to write to the student.",
    };
  }

  const forStudent = {
    greeting: student.firstName ? `Hello ${student.firstName},` : "Hello,",
    details,
    quote: quote("Message from your tutor", snapshot.reply),
    action: { label: "See your classes", url: `${siteUrl}/bsc-admissions` },
    footer: "Questions? Just reply to this email.",
  };
  if (kind === "confirmed") {
    const link = httpLink(snapshot.meeting_link);
    return {
      ...forStudent,
      subject: `Your class is confirmed: ${topic}`,
      intro: link
        ? "Your class is confirmed."
        : "Your class is confirmed. You will find the meeting link on the site once it has been added.",
      details: link ? [...details, { label: "Meeting link", value: link, isLink: true }] : details,
    };
  }
  if (kind === "declined") {
    return {
      ...forStudent,
      subject: `Your class request was declined: ${topic}`,
      intro: "Sorry, your class request was declined. You can request another time on the site.",
    };
  }
  return {
    ...forStudent,
    subject: `Your class was cancelled: ${topic}`,
    intro: "Sorry, your class was cancelled. You can request another time on the site.",
  };
}

const toText = ({ greeting, intro, details, quote, action, footer }: Content) =>
  [
    greeting,
    intro,
    details.map(({ label, value }) => `${label}: ${value}`).join("\n"),
    quote ? `${quote.label}:\n${quote.text}` : null,
    `${action.label}: ${action.url}`,
    footer,
  ].filter(Boolean).join("\n\n");

function toHtml({ greeting, intro, details, quote, action, footer }: Content): string {
  const paragraph = (html: string) => `<p style="margin:0 0 16px">${html}</p>`;
  const detailLines = details.map(({ label, value, isLink }) => {
    const safe = escapeHtml(value);
    return `<strong>${escapeHtml(label)}:</strong> ${isLink ? `<a href="${safe}">${safe}</a>` : safe}`;
  });
  return [
    '<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#ffffff">',
    '<div style="max-width:560px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#0f172a">',
    paragraph(escapeHtml(greeting)),
    paragraph(escapeHtml(intro)),
    paragraph(detailLines.join("<br>")),
    quote
      ? paragraph(
        `<strong>${escapeHtml(quote.label)}:</strong><br>${escapeHtml(quote.text).replace(/\r?\n/g, "<br>")}`,
      )
      : "",
    paragraph(`<a href="${escapeHtml(action.url)}"><strong>${escapeHtml(action.label)}</strong></a>`),
    `<p style="margin:0;font-size:14px;color:#475569">${escapeHtml(footer)}</p>`,
    "</div></body></html>",
  ].join("");
}

function emailFor(row: QueuedEmail, student: Student, settings: Settings): Email {
  const content = contentFor(row, student, settings.siteUrl);
  const isForOwner = OWNER_KINDS.includes(row.kind);
  return {
    from: settings.from,
    to: [isForOwner ? settings.owner : student.address],
    reply_to: isForOwner ? student.address : settings.owner,
    subject: oneLine(content.subject, 250),
    html: toHtml(content),
    text: toText(content),
  };
}

// --- Resend ----------------------------------------------------------------

/** Its errors are logged and shown to admins, so they never quote the key or Resend's full answer. */
async function send(email: Email, idempotencyKey: string, apiKey: string) {
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // A repeated attempt can't deliver the same email twice.
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(email),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    const timedOut = cause instanceof Error && cause.name === "TimeoutError";
    throw new Error(timedOut ? "Resend did not answer in time" : "Could not reach Resend");
  }
  if (response.ok) {
    await response.body?.cancel();
    return;
  }

  const answer = await response.json().catch(() => null);
  const code = typeof answer?.name === "string" && /^[a-z_]{1,60}$/.test(answer.name)
    ? answer.name
    : "unknown_error";
  const problem = `Resend refused the email (${response.status}, ${code}).`;
  if (response.status === 429) {
    throw new ServiceError(`${problem} The sending limit was reached. It will be tried again.`);
  }
  if (response.status === 401 || code.includes("api_key")) {
    throw new ServiceError(`${problem} Is RESEND_API_KEY correct?`);
  }
  if (response.status === 403) {
    throw new Error(`${problem} Is the domain of EMAIL_FROM verified in Resend?`);
  }
  throw new Error(problem);
}

// --- Queue -----------------------------------------------------------------

function createDatabase() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }),
    },
  });
}
type Database = ReturnType<typeof createDatabase>;

/** Null when the account no longer exists. */
async function readStudent(db: Database, studentId: string): Promise<Student | null> {
  // Not profiles.email: students can edit that one.
  const { data, error } = await db.auth.admin.getUserById(studentId);
  if (error && error.status !== 404) throw new Error(`Could not read the account: ${error.message}`);
  const address = data?.user?.email;
  if (!address) return null;

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("first_name, last_name")
    .eq("user_id", studentId)
    .limit(1)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  return {
    address,
    firstName: oneLine(profile?.first_name, 50),
    fullName: oneLine(`${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`, 100),
  };
}

async function skip(db: Database, classId: string, kinds: Kind[], reason: string) {
  const { error } = await db
    .from("class_emails")
    .update({ skipped_reason: reason, last_error: null })
    .eq("class_id", classId)
    .in("kind", kinds)
    .is("sent_at", null)
    .is("skipped_reason", null);
  if (error) throw new Error(error.message);
}

/** Skips an email that later changes to the class have made pointless or wrong. */
async function skipIfOutdated(db: Database, row: QueuedEmail): Promise<boolean> {
  if (row.kind !== "requested" && row.kind !== "confirmed") return false;

  const { data, error } = await db
    .from("class_emails")
    .select("kind")
    .eq("class_id", row.class_id)
    .neq("id", row.id);
  if (error) throw new Error(error.message);
  const others = (data ?? []).map((other) => other.kind as Kind);

  if (row.kind === "confirmed") {
    if (!others.includes("cancelled_by_student") && !others.includes("cancelled_by_admin")) return false;
    await skip(db, row.class_id, ["confirmed"], "Cancelled before this was sent");
    return true;
  }

  if (others.length === 0) return false;
  // The owner never heard of this class, so the cancellation is no news either.
  // After a failed attempt that isn't certain, and the cancellation is sent.
  const isUnknownToOwner = others.includes("cancelled_by_student") &&
    !others.includes("confirmed") && row.attempts === 0;
  await skip(
    db,
    row.class_id,
    isUnknownToOwner ? ["requested", "cancelled_by_student"] : ["requested"],
    "Answered or cancelled before this was sent",
  );
  return true;
}

/** Stops a student who keeps requesting and cancelling from flooding the owner. */
async function reachedOwnerLimit(db: Database, studentId: string): Promise<boolean> {
  const { count, error } = await db
    .from("class_emails")
    .select("id", { count: "exact", head: true })
    .eq("snapshot->>student_id", studentId)
    .in("kind", OWNER_KINDS)
    .gte("sent_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (error) throw new Error(error.message || "Could not count the owner's emails");
  return (count ?? 0) >= OWNER_EMAILS_PER_STUDENT_PER_DAY;
}

/** Counts the attempt beforehand, so overlapping runs can't take the same email. */
async function claim(db: Database, row: QueuedEmail): Promise<boolean> {
  const attempts = row.attempts + 1;
  const retryMinutes = Math.min(2 ** attempts, LONGEST_RETRY_MINUTES);
  const { data, error } = await db
    .from("class_emails")
    .update({
      attempts,
      next_attempt_at: new Date(Date.now() + retryMinutes * 60_000).toISOString(),
    })
    .eq("id", row.id)
    .eq("attempts", row.attempts)
    .is("sent_at", null)
    .is("skipped_reason", null)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

async function updateRow(db: Database, id: string, changes: Record<string, unknown>) {
  const { error } = await db.from("class_emails").update(changes).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Adds what goes wrong to `errors`. */
async function sendQueuedEmails(db: Database, settings: Settings, deadline: number, errors: string[]) {
  const oldest = new Date(Date.now() - MAX_AGE_MS).toISOString();
  const { error: oldError } = await db
    .from("class_emails")
    .update({ skipped_reason: "Not sent within 24 hours" })
    .is("sent_at", null)
    .is("skipped_reason", null)
    .lt("created_at", oldest);
  if (oldError) throw new Error(oldError.message);

  const { data, error } = await db
    .from("class_emails")
    .select("id, class_id, kind, attempts, snapshot")
    .is("sent_at", null)
    .is("skipped_reason", null)
    .lte("next_attempt_at", new Date().toISOString())
    .order("created_at")
    .limit(BATCH_SIZE);
  if (error) throw new Error(error.message);

  for (const row of (data ?? []) as QueuedEmail[]) {
    if (Date.now() > deadline) break; // the rest stays queued
    if (await skipIfOutdated(db, row)) continue;
    // The owner must always hear that a confirmed class is off.
    const isLimited = OWNER_KINDS.includes(row.kind) && row.snapshot.previous_status !== "confirmed";
    if (isLimited && await reachedOwnerLimit(db, row.snapshot.student_id)) {
      await skip(db, row.class_id, [row.kind], "Daily limit of owner emails about this student");
      continue;
    }
    if (!await claim(db, row)) continue;

    try {
      const student = await readStudent(db, row.snapshot.student_id);
      if (!student) {
        await skip(db, row.class_id, [row.kind], "The student has no account or email address");
        continue;
      }
      await send(emailFor(row, student, settings), row.id, settings.apiKey);
      await updateRow(db, row.id, { sent_at: new Date().toISOString(), last_error: null });
    } catch (cause) {
      const message = messageOf(cause);
      errors.push(message);
      if (cause instanceof ServiceError) {
        await updateRow(db, row.id, {
          attempts: row.attempts,
          next_attempt_at: new Date().toISOString(),
        });
        break;
      }
      const isLastAttempt = row.attempts + 1 >= MAX_ATTEMPTS;
      await updateRow(db, row.id, {
        last_error: message,
        ...(isLastAttempt ? { skipped_reason: `Gave up after ${MAX_ATTEMPTS} attempts` } : {}),
      });
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
}

/** The error of a recent email that is waiting for a retry or was given up. */
async function findUnsentError(db: Database): Promise<string | null> {
  const { data, error } = await db
    .from("class_emails")
    .select("last_error")
    .is("sent_at", null)
    .not("last_error", "is", null)
    .gte("created_at", new Date(Date.now() - MAX_AGE_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.last_error ?? null;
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
    await sendQueuedEmails(db, readSettings(), deadline, errors);
    if (errors.length === 0) {
      // Without this the warning would disappear between two attempts.
      const unsentError = await findUnsentError(db);
      if (unsentError) errors.push(unsentError);
    }
  } catch (cause) {
    errors.push(messageOf(cause));
  }

  const lastError = errors[0] ?? null;
  if (lastError) console.error(errors.join("\n"));
  await db
    ?.from("class_email_status")
    .update({
      last_run_at: startedAt,
      last_error: lastError,
      ...(lastError ? {} : { last_success_at: startedAt }),
    })
    .eq("id", true);

  return Response.json({ ok: !lastError }, { status: lastError ? 500 : 200 });
});
