import { Button } from "@/components/ui/button";
import { useDownload } from "@/hooks/useDownload";
import { downloadNameOf, HOMEWORK_BUCKET } from "@/lib/homework";
import type { HandIn } from "./useHandIns";

interface HandInDownloadProps {
  handIn: HandIn;
  /** For example "AE1 Homework". */
  work: string;
  studentName: string;
}

/** Files from students are only downloaded, never opened inside the site. */
export function HandInDownload({ handIn, work, studentName }: HandInDownloadProps) {
  const download = useDownload();
  return (
    <Button
      size="sm"
      variant="navy"
      className="shrink-0"
      aria-label={`Download: ${work}, ${studentName}`}
      disabled={download.isPending}
      onClick={() =>
        download.mutate({
          bucket: HOMEWORK_BUCKET,
          path: handIn.file_path,
          fileName: downloadNameOf(work, studentName),
        })
      }
    >
      Download
    </Button>
  );
}
