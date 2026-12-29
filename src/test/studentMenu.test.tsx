import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { findLocked, findUnlocked, listAccess } from "@/components/admin/students/access";
import type { StudentFile } from "@/lib/studentFiles";
import StudentMenu from "@/pages/StudentMenu";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  bucket: vi.fn(),
  storage: { createSignedUrl: vi.fn(), upload: vi.fn(), remove: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn(), custom: vi.fn() },
  classToast: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc, storage: { from: mocks.bucket } },
}));
vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.classToast }));
// Needs browser features that jsdom does not have.
vi.mock("react-pdf", () => ({
  Document: ({ file }: { file: string }) => <p>PDF: {file}</p>,
  Page: () => null,
  pdfjs: { version: "test", GlobalWorkerOptions: {} },
}));

const DENIED = { message: "Denied" };

const profile = (user_id: string, first_name: string | null, overrides: object = {}) => ({
  user_id,
  first_name,
  last_name: null,
  email: `${user_id}@example.com`,
  enrollment_status: "active",
  target_programme: "bsc-aerospace",
  unlocked_materials: [] as string[],
  ...overrides,
});
type Profile = ReturnType<typeof profile>;

const personalFile = (overrides: Partial<StudentFile>): StudentFile => ({
  id: "file-1",
  student_id: "ana",
  kind: "notes",
  class_code: "AE1",
  title: null,
  file_path: "ana/old.pdf",
  uploaded_at: "2026-12-28T10:00:00Z",
  ...overrides,
});

const material = (material_id: string, title = material_id) => ({ material_id, title, subject: null, url: null });

let profiles: Profile[];
let names: { student_id: string; display_name: string }[] | null;
let files: StudentFile[] | null;
let handIns: object[];
let materials: object[] | null;
/** The error for each change of student_files, or null when it works. */
let fileRowError: typeof DENIED | null;
/** Every query of a table, to check what was sent. */
let queries: { table: string; query: ReturnType<typeof fakeQuery> }[];
/** Answers set_material_access: replace it to delay or refuse a change. */
let changeAccess: (codes: string[], unlock: boolean) => Promise<{ data: string[] | null; error: typeof DENIED | null }>;

const listOf = (rows: unknown[] | null) =>
  fakeQuery({ data: rows, error: rows ? null : DENIED, count: rows?.length });
const queriesOf = (table: string) => queries.filter((item) => item.table === table).map(({ query }) => query);
/** The arguments of a method over all queries of a table. */
const callsOf = (table: string, method: "upsert" | "delete" | "eq") =>
  queriesOf(table).flatMap((query) => query[method].mock.calls);
const rpcCalls = (name: string) => mocks.rpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args);

/** Changes the list as the database does. */
const saveAccess: typeof changeAccess = async (codes, unlock) => {
  const others = profiles[0].unlocked_materials.filter((code) => !codes.includes(code));
  profiles[0] = { ...profiles[0], unlocked_materials: unlock ? [...others, ...codes] : others };
  return { data: profiles[0].unlocked_materials, error: null };
};

let address = "";
const Address = () => {
  const { pathname, search } = useLocation();
  address = pathname + search;
  return null;
};
const renderMenu = (search = "") =>
  renderWithQueries(
    <MemoryRouter initialEntries={[`/admin/students${search}`]}>
      <StudentMenu />
      <Address />
    </MemoryRouter>,
  );
/** Opens Ana, and waits for her files and the materials. */
const renderAna = async () => {
  renderMenu("?student=ana");
  await screen.findByRole("button", { name: /^(upload|replace): AE1 class notes$/i });
  await screen.findByRole("group", { name: "AE1 How Aircraft Fly" });
};

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const confirm = async (title: string, answer: string) =>
  fireEvent.click(within(await screen.findByRole("alertdialog", { name: title })).getByRole("button", { name: answer }));

const makeFile = (name = "notes.pdf", type = "application/pdf", content = "%PDF-1.7 notes") =>
  new File([content], name, { type });
const choose = (label: string, file: File) =>
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("crypto", { randomUUID: () => "random" });
  // jsdom has neither; the dropdown needs both.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};

  profiles = [
    profile("ana", "ana smith"),
    profile("jose", "José Pérez", { enrollment_status: "pending" }),
    profile("zoe", "Zoe", { enrollment_status: "requested" }),
  ];
  names = [];
  files = [];
  handIns = [];
  materials = [];
  fileRowError = null;
  queries = [];
  changeAccess = saveAccess;

  mocks.from.mockImplementation((table: string) => {
    const rows: Record<string, unknown[] | null> = {
      profiles,
      student_names: names,
      student_files: files,
      materials,
    };
    const query = listOf(rows[table]);
    if (table === "student_files") {
      const answer = fakeQuery({ data: null, error: fileRowError });
      query.upsert.mockReturnValue(answer);
      query.delete.mockReturnValue(answer);
    }
    queries.push({ table, query });
    return query;
  });
  mocks.rpc.mockImplementation((name: string, args: { _codes: string[]; _unlocked: boolean }) => {
    if (name === "list_homework") return listOf(handIns);
    if (name === "set_material_access") return changeAccess(args._codes, args._unlocked);
    return Promise.resolve({ data: null, error: null });
  });
  mocks.bucket.mockReturnValue(mocks.storage);
  mocks.storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed.test/file" }, error: null });
  mocks.storage.upload.mockResolvedValue({ data: {}, error: null });
  mocks.storage.remove.mockResolvedValue({ data: [], error: null });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("choosing a student", () => {
  const openDropdown = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Choose a student" }));
    return screen.findByRole("combobox");
  };
  const options = () => screen.queryAllByRole("option").map((option) => option.textContent);

  it("lists everybody in alphabetical order, with their status", async () => {
    profiles.push(profile("no-name", null));
    names = [{ student_id: "zoe", display_name: "Bea" }];
    renderMenu();
    await openDropdown();

    expect(options()).toEqual([
      "ana smith Active",
      "Bea Inactive",
      "José Pérez Inactive",
      "no-name@example.com Active",
    ]);
  });

  it.each([
    ["JOSE perez", ["José Pérez Inactive"]],
    // The chosen name and the name of the account.
    ["bea", ["Bea Inactive"]],
    ["zoe", ["Bea Inactive"]],
    ["example.com", []],
  ])("finds %j by name only, ignoring capitals and accents", async (search, expected) => {
    names = [{ student_id: "zoe", display_name: "Bea" }];
    renderMenu();

    fireEvent.change(await openDropdown(), { target: { value: search } });

    await waitFor(() => expect(options()).toEqual(expected));
    if (expected.length === 0) expect(screen.getByText("No student with this name.")).toBeTruthy();
  });

  it("shows the email only for students with the same name", async () => {
    names = [{ student_id: "zoe", display_name: "Ana Smith" }];
    renderMenu();
    await openDropdown();

    expect(options().filter((option) => option!.includes("@"))).toHaveLength(2);
    expect(options()).toContain("José Pérez Inactive");
  });

  it("works with the keyboard and keeps the student in the address", async () => {
    renderMenu();
    const input = await openDropdown();
    await waitFor(() => expect(document.activeElement).toBe(input));
    await waitFor(() => expect(screen.getAllByRole("option")[0].getAttribute("aria-selected")).toBe("true"));

    fireEvent.keyDown(input, { key: "ArrowDown" });
    await waitFor(() => expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true"));
    fireEvent.keyDown(input, { key: "Enter" });

    expect(await screen.findByRole("heading", { level: 3, name: "José Pérez" })).toBeTruthy();
    expect(address).toBe("/admin/students?student=jose");
    await waitFor(() => expect(document.activeElement).toBe(button("Chosen student: José Pérez")));
  });

  it("also works from what was recently handed in, and moves the focus along", async () => {
    handIns = [{ file_path: "ana/AE2.pdf", class_code: "AE2", handed_in_at: "2026-12-29T10:00:00Z" }];
    renderMenu();

    fireEvent.click(await screen.findByRole("button", { name: "ana smith" }));

    const heading = await screen.findByRole("heading", { level: 3, name: "ana smith" });
    expect(address).toBe("/admin/students?student=ana");
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByText("Recently handed in")).toBeNull();
  });

  it("says so when the student in the address does not exist", async () => {
    renderMenu("?student=nobody");

    expect(await screen.findByText(/^This student could not be found/)).toBeTruthy();
  });

  it("uses the account names when the chosen ones can't be loaded", async () => {
    names = null;
    renderMenu();
    await openDropdown();

    expect(options()).toHaveLength(3);
    expect(screen.getByText(/^The names you chose could not be loaded/)).toBeTruthy();
  });
});

describe("the name", () => {
  it("can be changed without touching the account", async () => {
    await renderAna();
    click("Edit name");
    const field = screen.getByLabelText<HTMLInputElement>("Name you see");
    expect(field.value).toBe("ana smith");
    expect(screen.queryByRole("button", { name: "Use original name" })).toBeNull();

    fireEvent.change(field, { target: { value: "  " } });
    click("Save name");
    expect(screen.getByText("Please enter a name.")).toBeTruthy();

    fireEvent.change(field, { target: { value: " Ana Smith " } });
    names = [{ student_id: "ana", display_name: "Ana Smith" }];
    click("Save name");

    expect(await screen.findByRole("heading", { level: 3, name: "Ana Smith" })).toBeTruthy();
    expect(callsOf("student_names", "upsert")).toEqual([[{ student_id: "ana", display_name: "Ana Smith" }]]);
    expect(queriesOf("profiles").some((query) => query.update.mock.calls.length > 0)).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(button("Edit name")));
  });

  it("can go back to the original", async () => {
    names = [{ student_id: "ana", display_name: "Annie" }];
    await renderAna();
    click("Edit name");
    names = [];

    click("Use original name");

    expect(await screen.findByRole("heading", { level: 3, name: "ana smith" })).toBeTruthy();
    expect(callsOf("student_names", "delete")).toHaveLength(1);
    expect(callsOf("student_names", "eq")).toEqual([["student_id", "ana"]]);
  });
});

describe("the status", () => {
  const openStatus = () => click("Change status and programme");
  const saved = (overrides: object) => ({
    _student_id: "ana",
    _active: true,
    _programme: "bsc-aerospace",
    _lock_materials: false,
    ...overrides,
  });

  it("needs a programme to become active", async () => {
    profiles[0] = profile("ana", "ana smith", { enrollment_status: "requested", target_programme: null });
    await renderAna();
    expect(screen.getByText("Inactive")).toBeTruthy();
    openStatus();

    fireEvent.click(screen.getByRole("radio", { name: "Active" }));
    click("Save");
    expect(screen.getByRole("alert").textContent).toBe("Please choose a programme first.");
    expect(rpcCalls("set_student_status")).toEqual([]);

    fireEvent.change(screen.getByLabelText("Programme"), { target: { value: "msc-bridge" } });
    click("Save");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(rpcCalls("set_student_status")).toEqual([saved({ _programme: "msc-bridge" })]);
  });

  it.each([true, false])("asks before making someone inactive, with locking all files: %s", async (locks) => {
    await renderAna();
    openStatus();
    fireEvent.click(screen.getByRole("radio", { name: "Inactive" }));
    click("Save");

    expect(screen.getByRole("dialog", { name: "Make ana smith inactive?" })).toBeTruthy();
    expect(rpcCalls("set_student_status")).toEqual([]);
    if (locks) fireEvent.click(screen.getByRole("checkbox", { name: /^Also lock all files/ }));
    click("Make inactive");

    await waitFor(() =>
      expect(rpcCalls("set_student_status")).toEqual([saved({ _active: false, _lock_materials: locks })]),
    );
  });

  it("stays open with the reason when it can't be saved", async () => {
    await renderAna();
    mocks.rpc.mockImplementation(() => Promise.resolve({ data: null, error: DENIED }));
    openStatus();

    click("Save");

    expect((await screen.findByRole("alert")).textContent).toBe("Denied");
    expect(screen.getByRole("dialog", { name: "Change status" })).toBeTruthy();
  });
});

describe("what can be locked and unlocked", () => {
  const LISTED = [material("AE1T"), material("AE1E2"), material("AE1L"), material("misc", "Study_Planner.pdf")];

  it("is every lecture, homework and exercise, and any other file that exists", () => {
    const subjects = listAccess(LISTED);

    expect(subjects.map(({ name }) => name)).toEqual(["Aerospace Engineering", "Maths", "Physics", "Other"]);
    expect(subjects[0].rows[0].items.map(({ code, label }) => `${code} ${label}`)).toEqual([
      "AE1L Lecture",
      "AE1H Homework",
      "AE1E Exercises",
      "AE1E2 Exercises 2",
      "AE1T Level test",
    ]);
    expect(subjects[1].rows[0].items.map(({ code }) => code)).toEqual(["M1L", "M1H", "M1E"]);
    expect(subjects[3].rows[0].items).toEqual([{ code: "misc", label: "Study Planner" }]);
  });

  it("matches the exact codes, and knows unlocked files of a subject that are not listed", () => {
    const [engineering] = listAccess(LISTED);
    const unlocked = ["AE1L", "ae1h", "AE2L3", "M1L"];

    expect(findLocked([engineering.rows[0]], unlocked)).toEqual(["AE1H", "AE1E", "AE1E2", "AE1T"]);
    expect(findUnlocked(engineering, unlocked)).toEqual(["AE1L", "ae1h", "AE2L3"]);
  });
});

describe("access", () => {
  const tick = (label: string) =>
    within(screen.getByRole("group", { name: "AE1 How Aircraft Fly" })).getByRole<HTMLInputElement>("checkbox", {
      name: label,
    });
  const change = (codes: string[], unlock: boolean) => ({ _student_id: "ana", _codes: codes, _unlocked: unlock });

  it("sends only the changed code", async () => {
    profiles[0].unlocked_materials = ["AE1L", "M1L"];
    await renderAna();
    expect([tick("Lecture").checked, tick("Homework").checked]).toEqual([true, false]);

    fireEvent.click(tick("Homework"));

    await waitFor(() => expect(tick("Homework").checked).toBe(true));
    await screen.findByText("Saved");
    fireEvent.click(tick("Lecture"));
    await waitFor(() => expect(tick("Lecture").checked).toBe(false));
    expect(tick("Homework").checked).toBe(true);
    expect(rpcCalls("set_material_access")).toEqual([change(["AE1H"], true), change(["AE1L"], false)]);
  });

  it("undoes the tick and says why when it fails", async () => {
    await renderAna();
    let refuse = () => {};
    changeAccess = () =>
      new Promise((resolve) => {
        refuse = () => resolve({ data: null, error: DENIED });
      });

    fireEvent.click(tick("Lecture"));
    await waitFor(() => expect(tick("Lecture").checked).toBe(true));
    act(() => refuse());

    await waitFor(() => expect(tick("Lecture").checked).toBe(false));
    expect(mocks.toast.error).toHaveBeenCalledWith("The access could not be changed", { description: "Denied" });
    expect(screen.queryByText("Saved")).toBeNull();
  });

  it("keeps quick ticks after each other, also when one of them fails", async () => {
    await renderAna();
    const answers: (() => void)[] = [];
    changeAccess = (codes, unlock) =>
      new Promise((resolve) => {
        answers.push(() =>
          codes[0] === "AE1H" ? resolve({ data: null, error: DENIED }) : void saveAccess(codes, unlock).then(resolve),
        );
      });

    for (const label of ["Lecture", "Homework", "Exercises"]) fireEvent.click(tick(label));

    const checked = () => ["Lecture", "Homework", "Exercises"].map((label) => tick(label).checked);
    await waitFor(() => expect(checked()).toEqual([true, true, true]));
    for (const count of [1, 2, 3]) {
      await waitFor(() => expect(answers).toHaveLength(count));
      act(() => answers[count - 1]());
    }
    await waitFor(() => expect(checked()).toEqual([true, false, true]));
    await waitFor(() => expect(screen.queryByText("Saving...")).toBeNull());
    expect(profiles[0].unlocked_materials).toEqual(["AE1L", "AE1E"]);
  });

  it("unlocks what is still locked in a subject", async () => {
    profiles[0].unlocked_materials = ["PH1L", "PH2L"];
    await renderAna();
    fireEvent.click(screen.getAllByRole("button", { name: "Physics" }).pop()!);

    click("Unlock all: Physics");

    await waitFor(() =>
      expect(rpcCalls("set_material_access")).toEqual([
        change(["PH1H", "PH1E", "PH2H", "PH2E", "PH3L", "PH3H", "PH3E"], true),
      ]),
    );
  });

  it("asks before locking everything, including files that are not listed", async () => {
    profiles[0].unlocked_materials = ["AE1L", "M1L", "old-file"];
    await renderAna();

    click("Lock all: all subjects");
    await confirm("Lock all files of all subjects?", "Cancel");
    expect(rpcCalls("set_material_access")).toEqual([]);

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    click("Lock all: all subjects");
    await confirm("Lock all files of all subjects?", "Lock all");
    await waitFor(() =>
      expect(rpcCalls("set_material_access")).toEqual([change(["AE1L", "M1L", "old-file"], false)]),
    );
  });

  it("says so when the study materials can't be loaded", async () => {
    materials = null;
    renderMenu("?student=ana");

    expect(await screen.findByText("The study materials could not be loaded.")).toBeTruthy();
  });
});

describe("files by class", () => {
  it.each([
    ["Upload: AE1 class notes", "Choose a PDF: AE1 class notes", "notes"],
    ["Upload corrected: AE1 corrected homework", "Choose a PDF: AE1 corrected homework", "corrected_homework"],
    ["Upload corrected: AE1 corrected exercises", "Choose a PDF: AE1 corrected exercises", "corrected_exercises"],
  ])("can be uploaded with %s, also when nothing was handed in", async (name, label, kind) => {
    await renderAna();
    expect(button(name)).toBeTruthy();

    choose(label, makeFile("scan.PDF", ""));

    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("File uploaded"));
    expect(mocks.bucket).toHaveBeenCalledWith("student-files");
    const [path, uploaded, options] = mocks.storage.upload.mock.calls[0];
    expect([path, uploaded.type, options]).toEqual([
      "ana/random.pdf",
      "application/pdf",
      { contentType: "application/pdf" },
    ]);
    expect(callsOf("student_files", "upsert")).toEqual([
      [
        { student_id: "ana", kind, class_code: "AE1", title: null, file_path: "ana/random.pdf" },
        { onConflict: "student_id,kind,class_code" },
      ],
    ]);
    expect(mocks.storage.remove).not.toHaveBeenCalled();
  });

  const tooLarge = makeFile();
  Object.defineProperty(tooLarge, "size", { value: 25 * 1024 * 1024 + 1 });
  it.each([
    ["an image", makeFile("a.png", "image/png"), "Please choose a PDF file."],
    ["a renamed file", makeFile("a.pdf", "application/pdf", "<html>"), "This file is not a valid PDF."],
    ["a file over 25 MB", tooLarge, "This file is larger than 25 MB."],
  ])("can't be %s", async (_what, file, message) => {
    await renderAna();

    choose("Choose a PDF: AE1 class notes", file);

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(mocks.storage.upload).not.toHaveBeenCalled();
  });

  it("are replaced after a question, and then the old file is removed", async () => {
    files = [personalFile({})];
    // The new file is in place, so a failed clean-up does not count as a failure.
    mocks.storage.remove.mockResolvedValue({ data: null, error: DENIED });
    await renderAna();

    choose("Choose a PDF: AE1 class notes", makeFile());
    await confirm("Replace the AE1 class notes?", "Replace");

    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("File uploaded"));
    expect(mocks.storage.remove.mock.calls).toEqual([[["ana/old.pdf"]]]);
    expect(mocks.toast.error).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(button("Replace: AE1 class notes")));
  });

  it("leave nothing behind when the details can't be saved", async () => {
    files = [personalFile({})];
    fileRowError = DENIED;
    await renderAna();

    choose("Choose a PDF: AE1 class notes", makeFile());
    await confirm("Replace the AE1 class notes?", "Replace");

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith("The file could not be uploaded", expect.anything()),
    );
    // The new file and not the old one, which is still in use.
    expect(mocks.storage.remove.mock.calls).toEqual([[["ana/random.pdf"]]]);
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("are deleted after a question, first from the list and then from the storage", async () => {
    files = [personalFile({})];
    await renderAna();

    click("Delete: AE1 class notes");
    await confirm("Delete the AE1 class notes?", "Cancel");
    expect(callsOf("student_files", "delete")).toEqual([]);

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    click("Delete: AE1 class notes");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete the AE1 class notes?" });
    files = [];
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("button", { name: "Upload: AE1 class notes" })).toBeTruthy();
    expect(callsOf("student_files", "delete")).toHaveLength(1);
    expect(mocks.storage.remove.mock.calls).toEqual([[["ana/old.pdf"]]]);
  });

  it("stay in the storage when they can't be deleted from the list", async () => {
    files = [personalFile({})];
    fileRowError = DENIED;
    await renderAna();

    click("Delete: AE1 class notes");
    await confirm("Delete the AE1 class notes?", "Delete");

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith("The file could not be deleted", expect.anything()),
    );
    expect(mocks.storage.remove).not.toHaveBeenCalled();
  });

  it("open on the site without asking for feedback, while work from students is only downloaded", async () => {
    const downloads = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    files = [personalFile({})];
    names = [{ student_id: "ana", display_name: "Ana Smith" }];
    handIns = [
      { file_path: "ana/AE1.pdf", class_code: "AE1", handed_in_at: "2026-12-29T10:00:00Z" },
      { file_path: "jose/AE1E.pdf", class_code: "AE1E", handed_in_at: "2026-12-29T10:00:00Z" },
    ];
    await renderAna();

    // The exercises are from another student.
    expect(screen.getAllByRole("button", { name: /^download/i })).toHaveLength(1);
    click("Download: AE1 Homework, Ana Smith");
    await waitFor(() => expect(downloads).toHaveBeenCalledTimes(1));
    expect(mocks.storage.createSignedUrl).toHaveBeenCalledWith("ana/AE1.pdf", 60, {
      download: "AE1 Homework - Ana Smith.pdf",
    });
    expect(screen.queryByText(/^PDF:/)).toBeNull();

    click("Open: AE1 class notes");
    expect(await screen.findByText("PDF: https://signed.test/file")).toBeTruthy();
    click("Close");
    expect(mocks.toast.custom).not.toHaveBeenCalled();
  });

  it("can't be uploaded while the current ones are not known", async () => {
    files = null;
    renderMenu("?student=ana");

    expect(await screen.findByText("The personal files could not be loaded.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^upload/i })).toBeNull();
  });
});

describe("other files", () => {
  const upload = () => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Upload" }));

  it.each([
    ["plan.PNG", "", "png", "image/png"],
    [
      "plan.docx",
      "application/zip",
      "docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
  ])("can be %s, with the type of its extension", async (name, type, extension, expected) => {
    await renderAna();
    click("Upload file");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: " Study plan " } });
    choose("File", makeFile(name, type, "content"));

    upload();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.storage.upload.mock.calls[0][0]).toBe(`ana/random.${extension}`);
    expect(mocks.storage.upload.mock.calls[0][1].type).toBe(expected);
    expect(callsOf("student_files", "upsert")[0][0]).toEqual({
      student_id: "ana",
      kind: "other",
      class_code: null,
      title: "Study plan",
      file_path: `ana/random.${extension}`,
    });
  });

  it("need a title and a known type", async () => {
    await renderAna();
    click("Upload file");
    choose("File", makeFile("page.html", "text/html", "<html>"));

    upload();

    expect(await screen.findByText("Please enter a title.")).toBeTruthy();
    expect(screen.getByText(/^Please choose a PDF, image/)).toBeTruthy();
    expect(mocks.storage.upload).not.toHaveBeenCalled();
  });

  it("are downloaded with a readable name unless they are PDFs, and can be deleted", async () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    files = [
      personalFile({ id: "plan", kind: "other", class_code: null, title: "Planning", file_path: "ana/a.xlsx" }),
      personalFile({ id: "tips", kind: "other", class_code: null, title: "Tips", file_path: "ana/b.pdf" }),
    ];
    await renderAna();
    expect(button("Open: Tips")).toBeTruthy();

    click("Download: Planning");
    await waitFor(() =>
      expect(mocks.storage.createSignedUrl).toHaveBeenCalledWith("ana/a.xlsx", 60, {
        download: "Planning - ana smith.xlsx",
      }),
    );

    click("Delete: Planning");
    await confirm("Delete Planning?", "Delete");
    await waitFor(() => expect(mocks.storage.remove).toHaveBeenCalledWith(["ana/a.xlsx"]));
  });
});
