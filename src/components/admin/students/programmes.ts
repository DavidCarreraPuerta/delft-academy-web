/** The database accepts the same codes. */
export const PROGRAMMES = [
  { code: "bsc-aerospace", name: "BSc Aerospace" },
  { code: "bsc-year-1", name: "BSc Year 1" },
  { code: "msc-bridge", name: "MSc Bridge" },
];

export const programmeNameOf = (code: string | null) =>
  code ? (PROGRAMMES.find((programme) => programme.code === code)?.name ?? code) : "No programme";
