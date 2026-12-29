import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MaterialsVault, type MaterialsView } from "@/components/enrollment/MaterialsVault";
import type { StudentFile } from "@/lib/studentFiles";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  from: vi.fn(),
  bucket: vi.fn(),
  createSignedUrl: vi.fn(),
  list: vi.fn(),
  upload: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), custom: vi.fn() },
}));

// Replaces both real clients, so no Supabase connection is ever created.
const supabaseMock = vi.hoisted(() => () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: mocks.from,
    storage: { from: mocks.bucket },
  },
}));
vi.mock("@/integrations/supabase/client", supabaseMock);
vi.mock("@/lib/supabase", supabaseMock);
vi.mock("sonner", () => ({ toast: mocks.toast }));

// Needs browser features that jsdom does not have.
vi.mock("react-pdf", () => ({
  Document: ({ file }: { file: string }) => <p>PDF: {file}</p>,
  Page: () => null,
  pdfjs: { version: "test", GlobalWorkerOptions: {} },
}));

const DENIED = { message: "Denied" };
/** The student's own files. Null makes them fail to load. */
let personalFiles: StudentFile[] | null = [];

const HANDED_IN = { name: "AE1.pdf", created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-29T10:00:00Z" };

const showFiles = (ids: string[], unlocked: string[], view: MaterialsView) => {
  const rows = ids.map((id) => ({ material_id: id, subject: null, title: id, url: `materials/${id}.pdf` }));
  mocks.from.mockImplementation((table: string) => {
    if (table === "student_files") return fakeQuery({ data: personalFiles, error: personalFiles ? null : DENIED });
    return fakeQuery({ data: rows, error: null });
  });
  renderWithQueries(<MaterialsVault view={view} profile={{ unlocked_materials: unlocked }} />);
};
const toggle = async (name: RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const toggleClass = (code: string) => toggle(new RegExp(`^${code} `));

/** Shows the given files and opens one class. */
const openClass = async (code: string, ids: string[], unlocked: string[], view: MaterialsView = "syllabus") => {
  showFiles(ids, unlocked, view);
  await toggle(code.startsWith("AE") ? /^aerospace/i : code.startsWith("PH") ? /^physics/i : /^maths/i);
  await toggleClass(code);
  // The student's own files and what was handed in.
  await waitFor(() => expect(screen.queryByText("Loading...")).toBeNull());
};
const openAE1 = (ids: string[], unlocked: string[], view?: MaterialsView) => openClass("AE1", ids, unlocked, view);

const tiles = (code = "AE1") =>
  within(screen.getByRole("region", { name: new RegExp(`^${code} `) }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

const makeFile = (name = "My essay.pdf", type = "application/pdf", content = "%PDF-1.7 homework") =>
  new File([content], name, { type });
const drop = (target: Element, ...files: File[]) =>
  fireEvent.drop(target, { dataTransfer: { types: ["Files"], files } });
const findEmptyBox = (work = "AE1 homework") =>
  screen.findByRole("button", { name: `Hand in Drop PDF here or click ${work}` });
const findFilledBox = (work = "AE1 homework") =>
  screen.findByRole("button", { name: `Handed in on 29 December Replace ${work}` });

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  personalFiles = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });
  mocks.bucket.mockReturnValue({
    createSignedUrl: mocks.createSignedUrl,
    list: mocks.list,
    upload: mocks.upload,
  });
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed.test/file.pdf" }, error: null });
  mocks.list.mockResolvedValue({ data: [], error: null });
  mocks.upload.mockResolvedValue({ data: {}, error: null });
});

describe("the tiles of How Aircraft Fly", () => {
  it("open even without any files", async () => {
    await openAE1([], []);

    expect(tiles()).toEqual([
      "Class notes Coming soon",
      "Lecture slides Coming soon",
      "Homework Coming soonHand in Locked",
    ]);
  });

  it("are locked for files the student has no access to", async () => {
    await openAE1(["AE1L", "AE1N", "AE1H"], []);

    expect(tiles()).toEqual(["Class notes Locked", "Lecture slides Locked", "Homework LockedHand in Locked"]);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it.each([
    ["Class notes", "AE1N"],
    ["Lecture slides", "AE1L"],
    ["Homework", "AE1H"],
  ])("open the file of %s, and show nothing but that name", async (label, id) => {
    await openAE1([id], [id]);
    const tile = screen.getByRole("button", { name: label });
    expect(tile.textContent).toBe(label);

    fireEvent.click(tile);

    expect(await screen.findByText("PDF: https://signed.test/file.pdf")).toBeTruthy();
    expect(mocks.bucket).toHaveBeenCalledWith("materials");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(`${id}.pdf`, 60);
  });

  it("list extra files below", async () => {
    await openAE1(["AE1L", "AE1L2"], ["AE1L2"]);

    expect(tiles()).toHaveLength(4);
    expect(tiles()[3]).toContain("Lecture 2");
  });

  it("are not used on the dashboard", async () => {
    await openAE1(["AE1L", "AE1E"], [], "all");

    expect(tiles()).toEqual(["Lecture Locked", "Exercises Locked"]);
  });
});

describe("the tiles of the other classes", () => {
  const CODES = "M1 M2 M3 M4 M5 M6 M7 PH1 PH2 PH3 AE1 AE2 AE3 AE4 AE5 AE6 AE7".split(" ");

  it.each<[MaterialsView, string[]]>([
    ["syllabus", ["Class notes Coming soon", "Lecture slides Coming soon", "Homework Coming soonHand in Locked"]],
    ["exercises", ["Exercises Coming soonHand in Locked"]],
  ])(
    "exist for every class in the %s view, even without files",
    async (view, expected) => {
      showFiles([], [], view);
      for (const subject of [/^maths/i, /^physics/i, /^aerospace/i]) await toggle(subject);

      for (const code of CODES) {
        await toggleClass(code);
        await waitFor(() => expect([code, tiles(code)]).toEqual([code, expected]));
        await toggleClass(code);
      }
    },
    // Opens all 17 classes
    20_000,
  );

  it.each([
    ["M2", "syllabus", ["M2E"], "Coming soon", 1],
    ["M6", "syllabus", ["M6E", "M6N"], "1 file", 1],
    ["AE4", "exercises", ["AE4L"], "Coming soon", 0],
  ] as const)("say so when the main file of %s is missing", async (code, view, ids, header, tile) => {
    await openClass(code, [...ids], [`${code}L`, `${code}E`], view);

    expect(screen.getByRole("button", { name: new RegExp(`^${code} `) }).textContent).toContain(header);
    expect(tiles(code)[tile]).toContain("Coming soon");
  });

  it("keep level tests and extra exercises below", async () => {
    await openClass("M1", ["M1E", "M1E2", "M1T"], ["M1T"], "exercises");

    expect(tiles("M1")).toEqual(["Exercises LockedHand in Locked", "Exercises 2 Locked", "Level test Open"]);
    await toggle(/^level test/i);
    expect(await screen.findByText("PDF: https://signed.test/file.pdf")).toBeTruthy();
    expect(mocks.createSignedUrl).toHaveBeenCalledWith("M1T.pdf", 60);
  });
});

describe("what can be handed in", () => {
  it.each<[string, MaterialsView, string, string]>([
    ["M1", "syllabus", "M1H", "M1.pdf"],
    ["PH1", "syllabus", "PH1H", "PH1.pdf"],
    ["M1", "exercises", "M1E", "M1E.pdf"],
    // There is no exercise file for this class.
    ["AE4", "exercises", "AE4E", "AE4E.pdf"],
  ])("for %s in the %s view needs %s and is saved as %s", async (code, view, unlocked, fileName) => {
    await openClass(code, [], [unlocked], view);

    drop(await findEmptyBox(`${code} ${view === "syllabus" ? "homework" : "exercises"}`), makeFile());

    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1));
    expect(mocks.upload.mock.calls[0][0]).toBe(`user-1/${fileName}`);
    expect(mocks.upload.mock.calls[0][1].name).toBe(fileName);
  });

  it.each<[MaterialsView, string]>([
    ["syllabus", "AE1E"],
    ["exercises", "AE1H"],
  ])("is locked in the %s view with only %s", async (view, unlocked) => {
    await openAE1([], [unlocked], view);

    expect(tiles().pop()).toContain("Hand in Locked");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("keeps exercises apart from homework, also in the texts", async () => {
    mocks.list.mockResolvedValue({ data: [HANDED_IN], error: null });
    await openAE1([], ["AE1E"], "exercises");
    const box = await findEmptyBox("AE1 exercises");
    mocks.list.mockResolvedValue({ data: [HANDED_IN, { ...HANDED_IN, name: "AE1E.pdf" }], error: null });

    drop(box, makeFile());
    const filledBox = await findFilledBox("AE1 exercises");
    expect(mocks.toast.success).toHaveBeenCalledWith("Your exercises were handed in");

    drop(filledBox, makeFile());
    const dialog = await screen.findByRole("alertdialog", { name: "Replace your exercises?" });
    expect(dialog.textContent).not.toMatch(/homework/i);
  });

  it("is looked up once for all open classes, and again after an upload", async () => {
    await openAE1([], ["AE1H", "AE2H"]);
    await findEmptyBox();
    await toggleClass("AE2");
    const secondBox = await findEmptyBox("AE2 homework");
    expect(mocks.list).toHaveBeenCalledTimes(1);

    // Neither box may stop the other from working, nor a file beside them from being ignored.
    expect(drop(document.body, makeFile())).toBe(false);
    expect(mocks.upload).not.toHaveBeenCalled();
    drop(secondBox, makeFile());

    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.upload.mock.calls[0][0]).toBe("user-1/AE2.pdf");
  });
});

describe("the student's own files", () => {
  const own = (kind: StudentFile["kind"], class_code: string | null, title: string | null = null, extension = "pdf") => ({
    id: `${kind}-${class_code ?? title}`,
    student_id: "user-1",
    kind,
    class_code,
    title,
    file_path: `user-1/${kind}.${extension}`,
    uploaded_at: "2026-12-28T10:00:00Z",
  });
  const header = (code: string) => screen.getByRole("button", { name: new RegExp(`^${code} `) }).textContent;

  it("take the class notes tile without any unlocking, with a shared file listed below", async () => {
    personalFiles = [own("notes", "AE1")];
    await openAE1(["AE1N"], []);

    expect(tiles()[0]).toBe("Class notes");
    expect(tiles()[3]).toBe("Class notes (shared) Locked");
    expect(header("AE1")).toContain("2 files");
    expect(screen.getByRole("button", { name: /^aerospace/i }).textContent).toContain("2 files");

    fireEvent.click(screen.getByRole("button", { name: "Class notes" }));
    expect(await screen.findByText("PDF: https://signed.test/file.pdf")).toBeTruthy();
    expect(mocks.bucket).toHaveBeenCalledWith("student-files");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith("user-1/notes.pdf", 60);

    // Feedback is only asked about the shared materials.
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(mocks.toast.custom).not.toHaveBeenCalled();
  });

  it.each<[MaterialsView, StudentFile["kind"], string]>([
    ["syllabus", "corrected_homework", "homework"],
    ["exercises", "corrected_exercises", "exercises"],
  ])("show corrections in the %s view, also when handing in is locked", async (view, kind, work) => {
    personalFiles = [own("corrected_homework", "AE1"), own("corrected_exercises", "AE1")];
    await openAE1([], [], view);

    expect(tiles().pop()).toContain("Hand in Locked");
    expect(header("AE1")).toContain("1 file");
    fireEvent.click(screen.getByRole("button", { name: `See corrections AE1 ${work}` }));
    await waitFor(() => expect(mocks.createSignedUrl).toHaveBeenCalledWith(`user-1/${kind}.pdf`, 60));
  });

  it("outside a class are listed on the syllabus page only, and only when there are any", async () => {
    personalFiles = [own("other", null, "Study plan"), own("other", null, "Planning", "xlsx")];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    showFiles([], [], "syllabus");
    const block = within(await screen.findByRole("region", { name: "Your files" }));

    expect(block.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Study plan Open",
      "Planning Download",
    ]);
    fireEvent.click(block.getByRole("button", { name: /^Planning/ }));
    await waitFor(() =>
      expect(mocks.createSignedUrl).toHaveBeenCalledWith("user-1/other.xlsx", 60, { download: "Planning.xlsx" }),
    );
    expect(screen.queryByText(/^PDF:/)).toBeNull();
  });

  it.each<[MaterialsView, StudentFile[]]>([
    ["exercises", [own("other", null, "Study plan")]],
    ["syllabus", [own("notes", "AE1")]],
  ])("have no block of their own in the %s view without such files", async (view, files) => {
    personalFiles = files;
    await openAE1([], [], view);

    expect(screen.queryByText("Your files")).toBeNull();
  });

  it("don't look like coming soon when they fail to load, and can be loaded again", async () => {
    personalFiles = null;
    await openAE1([], []);

    expect((await screen.findByRole("alert")).textContent).toContain("Your personal files could not be loaded.");
    expect(tiles()[0]).toBe("Class notes Not loaded");
    expect(header("AE1")).not.toContain("Coming soon");

    personalFiles = [own("notes", "AE1")];
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(tiles()[0]).toBe("Class notes"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("are asked for once, for this student only", async () => {
    await openAE1([], []);
    await toggleClass("AE2");

    const queries = mocks.from.mock.calls
      .map(([table], index) => ({ table, query: mocks.from.mock.results[index].value }))
      .filter(({ table }) => table === "student_files");
    expect(queries).toHaveLength(1);
    expect(queries[0].query.eq).toHaveBeenCalledWith("student_id", "user-1");
  });
});

describe("handing in", () => {
  it("uploads a dropped PDF to the student's own folder and shows the day", async () => {
    await openAE1([], ["AE1H"]);
    const box = await findEmptyBox();
    expect(mocks.list).toHaveBeenCalledWith("user-1");
    mocks.list.mockResolvedValue({ data: [HANDED_IN], error: null });

    drop(box, makeFile());

    expect(await findFilledBox()).toBeTruthy();
    expect(mocks.bucket).toHaveBeenCalledWith("homework");
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.upload).toHaveBeenCalledWith("user-1/AE1.pdf", expect.any(File), {
      upsert: true,
      contentType: "application/pdf",
    });
    expect(mocks.toast.success).toHaveBeenCalledWith("Your homework was handed in");
  });

  it("gives a chosen PDF without a type the right type and name", async () => {
    await openAE1([], ["AE1H"]);
    await findEmptyBox();

    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [makeFile("scan.PDF", "")] },
    });

    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1));
    const uploaded: File = mocks.upload.mock.calls[0][1];
    expect([uploaded.name, uploaded.type]).toEqual(["AE1.pdf", "application/pdf"]);
    expect(uploaded.size).toBe(makeFile().size);
  });

  const tooLarge = makeFile();
  Object.defineProperty(tooLarge, "size", { value: 10 * 1024 * 1024 + 1 });

  it.each<[string, File[], string]>([
    ["several files", [makeFile(), makeFile()], "Please hand in one PDF file."],
    ["a Word file", [makeFile("essay.docx", "application/msword")], "Only PDF files can be handed in."],
    ["an empty file", [makeFile("a.pdf", "application/pdf", "")], "This file is empty."],
    ["a file over 10 MB", [tooLarge], "This file is larger than 10 MB."],
    ["a renamed file", [makeFile("a.pdf", "application/pdf", "<html>")], "This file is not a valid PDF."],
  ])("refuses %s", async (_what, files, message) => {
    await openAE1([], ["AE1H"]);

    drop(await findEmptyBox(), ...files);

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("asks before replacing", async () => {
    mocks.list.mockResolvedValue({ data: [HANDED_IN], error: null });
    await openAE1([], ["AE1H"]);

    drop(await findFilledBox(), makeFile());
    fireEvent.click(await screen.findByRole("button", { name: "Keep the old one" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.upload).not.toHaveBeenCalled();

    drop(await findFilledBox(), makeFile());
    const dialog = await screen.findByRole("alertdialog", { name: "Replace your homework?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Replace" }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1));
  });

  it("announces the upload and ignores a second file meanwhile", async () => {
    mocks.upload.mockReturnValue(new Promise(() => {}));
    await openAE1([], ["AE1H"]);
    drop(await findEmptyBox(), makeFile());

    const box = await screen.findByRole("button", { name: "Handing in... AE1 homework" });
    expect(screen.getByRole("status").textContent).toBe("Handing in your homework");
    expect(box.getAttribute("aria-disabled")).toBe("true");

    drop(box, makeFile());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.upload).toHaveBeenCalledTimes(1);
  });

  it("says so when the upload fails, and can try again", async () => {
    mocks.upload.mockResolvedValue({ data: null, error: { message: "Denied" } });
    await openAE1([], ["AE1H"]);
    drop(await findEmptyBox(), makeFile());

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith("Your homework could not be handed in", expect.anything()),
    );
    expect(mocks.toast.success).not.toHaveBeenCalled();
    await waitFor(async () => expect((await findEmptyBox()).getAttribute("aria-disabled")).toBe("false"));
  });

  it("does not look like nothing was handed in when the status fails to load", async () => {
    mocks.list.mockResolvedValue({ data: null, error: { message: "Denied" } });
    await openAE1([], ["AE1H"]);

    expect((await screen.findByRole("alert")).textContent).toContain("We could not check your homework.");
    expect(screen.queryByRole("button", { name: /^hand in/i })).toBeNull();

    mocks.list.mockResolvedValue({ data: [HANDED_IN], error: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await findFilledBox()).toBeTruthy();
  });

  it("keeps the page when a file is dropped beside the box", async () => {
    await openAE1([], ["AE1H"]);
    await findEmptyBox();

    // False means that the browser's own action, opening the file, was prevented.
    expect(drop(document.body, makeFile())).toBe(false);
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
