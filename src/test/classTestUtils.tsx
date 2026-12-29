import type { ReactElement } from "react";
import { vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ClassRow } from "@/components/classes/useClasses";

const HOUR = 60 * 60_000;

/** A 60-minute class. Times are relative to the real clock, so no fake timers are needed. */
export function makeClass(startsInHours: number, overrides: Partial<ClassRow> = {}): ClassRow {
  const start = Date.now() + startsInHours * HOUR;
  return {
    id: "class-1",
    student_id: "user-1",
    starts_at: new Date(start).toISOString(),
    ends_at: new Date(start + HOUR).toISOString(),
    topic: "Calculus",
    notes: null,
    status: "confirmed",
    meeting_link: null,
    reply: null,
    cancelled_by: null,
    late_cancellation: false,
    charge_waived: false,
    waive_reason: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

const CHAINED = [
  "select",
  "insert",
  "update",
  "upsert",
  "delete",
  "eq",
  "in",
  "or",
  "gte",
  "order",
  "range",
] as const;
type ChainedMethod = (typeof CHAINED)[number];

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
  /** Total number of rows, for queries that ask for it. */
  count?: number;
}

type FakeQuery = Record<ChainedMethod | "single" | "maybeSingle", ReturnType<typeof vi.fn>> & {
  then: (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) => unknown;
};

/** Stands in for a Supabase query: every filter can be chained, and awaiting it gives `result`. */
export function fakeQuery(result: QueryResult): FakeQuery {
  const query = {} as FakeQuery;
  for (const method of CHAINED) query[method] = vi.fn(() => query);
  query.single = vi.fn(() => Promise.resolve(result));
  query.maybeSingle = vi.fn(() => Promise.resolve(result));
  query.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  return query;
}

export function renderWithQueries(ui: ReactElement) {
  // The hooks retry once by themselves; without a delay that costs no test time.
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
