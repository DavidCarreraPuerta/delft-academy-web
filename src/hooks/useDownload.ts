import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface Download {
  bucket: string;
  path: string;
  /** The name that the file gets on the user's computer. */
  fileName: string;
}

/** Downloads a private file through a short-lived address, without opening it inside the site. */
export function useDownload() {
  return useMutation({
    networkMode: "always",
    mutationFn: async ({ bucket, path, fileName }: Download) => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60, { download: fileName });
      if (error) throw error;

      const link = document.createElement("a");
      link.href = data.signedUrl;
      link.rel = "noreferrer";
      document.body.append(link);
      link.click();
      link.remove();
    },
    onError: (error) => {
      console.error("Could not download the file:", error);
      toast.error("The file could not be downloaded", { description: "Please try again." });
    },
  });
}
