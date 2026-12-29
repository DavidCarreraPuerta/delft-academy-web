import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDownload } from "@/hooks/useDownload";
import { supabase } from "@/integrations/supabase/client";
import { fileNameOf } from "@/lib/homework";
import { extensionOf, STUDENT_FILES_BUCKET, type StudentFile } from "@/lib/studentFiles";

/** Only PDFs can be shown on the site; other files are downloaded. */
export const opensOnSite = (file: StudentFile) => extensionOf(file.file_path) === "pdf";

/** Opens personal files. The page shows PdfViewer while there is a `pdfUrl`. */
export function useOpenStudentFile() {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const download = useDownload();

  const openPdf = useMutation({
    networkMode: "always",
    mutationFn: async (path: string) => {
      const { data, error } = await supabase.storage.from(STUDENT_FILES_BUCKET).createSignedUrl(path, 60);
      if (error) throw error;
      return data.signedUrl;
    },
    onSuccess: setPdfUrl,
    onError: (error) => {
      console.error("Could not open the file:", error);
      toast.error("This file could not be opened", { description: "Please try again." });
    },
  });

  /** The name is only used for downloads, and has no extension. */
  const openFile = (file: StudentFile, name: string) => {
    if (opensOnSite(file)) {
      openPdf.mutate(file.file_path);
    } else {
      download.mutate({
        bucket: STUDENT_FILES_BUCKET,
        path: file.file_path,
        fileName: fileNameOf(name, extensionOf(file.file_path)),
      });
    }
  };

  return { openFile, pdfUrl, closePdf: () => setPdfUrl(null) };
}
