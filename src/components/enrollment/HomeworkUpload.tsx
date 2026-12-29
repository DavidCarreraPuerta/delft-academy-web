import { useRef, useState, type DragEvent } from "react";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useSessionUserId } from "@/hooks/useSessionUserId";
import {
  findFileProblem,
  formatHandInDay,
  handInFileCode,
  HOMEWORK_BUCKET,
  type HandInKind,
} from "@/lib/homework";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const BOX =
  "relative flex w-full flex-1 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-2 text-center";

interface HomeworkUploadProps {
  classCode: string;
  kind: HandInKind;
}

/** Box to hand in, or replace, the homework or exercises of one class. */
export const HomeworkUpload = ({ classCode, kind }: HomeworkUploadProps) => {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  const boxRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isChecking = useRef(false);
  const [isDraggedOver, setIsDraggedOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Waits for the student to confirm that the earlier file may be replaced. */
  const [replacement, setReplacement] = useState<File | null>(null);

  const fileName = `${handInFileCode(classCode, kind)}.pdf`;
  const ownFilesKey = ["homework", userId];
  const uploadKey = ["homework-upload", userId, fileName];

  // One list for all classes. It stays fresh for a while, so opening another class does not load it again.
  const ownFiles = useQuery({
    queryKey: ownFilesKey,
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    retry: 1,
    networkMode: "always",
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(HOMEWORK_BUCKET).list(userId);
      if (error) throw error;
      return data;
    },
  });
  const handedIn = ownFiles.data?.find(({ name }) => name === fileName);
  const handedInAt = handedIn?.updated_at || handedIn?.created_at;

  const upload = useMutation({
    mutationKey: uploadKey,
    networkMode: "always",
    mutationFn: async (file: File) => {
      // Storage goes by the type of the file itself, which can be missing on the student's computer.
      const pdf = new File([file], fileName, { type: "application/pdf" });
      const { error } = await supabase.storage
        .from(HOMEWORK_BUCKET)
        .upload(`${userId}/${fileName}`, pdf, { upsert: true, contentType: "application/pdf" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Your ${kind} ${kind === "homework" ? "was" : "were"} handed in`);
      // "all": also when the student closed the class in the meantime.
      return queryClient.invalidateQueries({ queryKey: ownFilesKey, refetchType: "all" });
    },
    onError: (error) => {
      console.error(`Could not hand in the ${kind}:`, error);
      toast.error(`Your ${kind} could not be handed in`, {
        description: "Check your connection and try again. If it keeps failing, contact your tutor.",
      });
    },
  });
  // Counted in the cache, so that an upload is still known after closing and opening the class.
  const isUploading = useIsMutating({ mutationKey: uploadKey }) > 0;
  const canHandIn = ownFiles.isSuccess && !isUploading;

  const handleFiles = async (files: File[]) => {
    if (!canHandIn || isChecking.current || queryClient.isMutating({ mutationKey: uploadKey }) > 0) return;
    isChecking.current = true;
    setProblem(null);
    const found = await findFileProblem(files);
    isChecking.current = false;

    if (found) setProblem(found);
    else if (handedIn) setReplacement(files[0]);
    else upload.mutate(files[0]);
  };

  const handleDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = canHandIn ? "copy" : "none";
    setIsDraggedOver(canHandIn);
  };

  const handleDragLeave = (event: DragEvent) => {
    // Moving over the text inside the box also counts as leaving.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDraggedOver(false);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDraggedOver(false);
    void handleFiles(Array.from(event.dataTransfer.files));
  };

  if (userId === null) {
    return (
      <p className={cn(BOX, "border-slate-300 text-sm text-slate-600")}>{`Log in again to hand in your ${kind}.`}</p>
    );
  }

  if (ownFiles.isError) {
    return (
      <div role="alert" className={cn(BOX, "gap-2 border-red-300 bg-red-50 text-sm font-medium text-red-900")}>
        <p>{`We could not check your ${kind}.`}</p>
        <Button size="sm" variant="navy" onClick={() => void ownFiles.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const renderBoxText = () => {
    if (isUploading) {
      return (
        <>
          <Loader2 className="h-5 w-5 animate-spin text-orange-500" aria-hidden="true" />
          <span className="font-semibold">Handing in...</span>
        </>
      );
    }
    if (ownFiles.isPending) return <span className="text-sm text-slate-600">Loading...</span>;
    if (handedIn) {
      return (
        <>
          <span className="font-semibold">
            {handedInAt ? `Handed in on ${formatHandInDay(handedInAt)}` : "Handed in"}
          </span>{" "}
          <span className="text-sm font-bold text-orange-700 underline">Replace</span>
        </>
      );
    }
    return (
      <>
        <span className="font-semibold">Hand in</span>{" "}
        <span className="text-sm text-slate-600">Drop PDF here or click</span>
      </>
    );
  };

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col gap-2">
      <button
        ref={boxRef}
        type="button"
        // Not "disabled", which would lose the keyboard focus during an upload.
        aria-disabled={!canHandIn}
        onClick={() => canHandIn && inputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          BOX,
          "text-base text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500",
          canHandIn ? "hover:border-orange-500 hover:bg-orange-50" : "cursor-default",
          isDraggedOver ? "border-orange-500 bg-orange-100" : "border-slate-400 bg-white",
        )}
      >
        {renderBoxText()}{" "}
        {/* Tells the boxes apart for screen readers when several classes are open. */}
        <span className="sr-only">{`${classCode} ${kind}`}</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Otherwise choosing the same file again would do nothing.
          event.target.value = "";
          if (files.length > 0) void handleFiles(files);
        }}
      />
      {problem && (
        <p role="alert" className="text-center text-sm font-medium text-red-700">
          {problem}
        </p>
      )}
      <p role="status" className="sr-only">
        {isUploading ? `Handing in your ${kind}` : ""}
      </p>

      <AlertDialog open={replacement !== null} onOpenChange={(isOpen) => !isOpen && setReplacement(null)}>
        <AlertDialogContent onCloseAutoFocus={() => boxRef.current?.focus()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Replace your ${kind}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              The PDF you handed in before will be overwritten. You can't undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the old one</AlertDialogCancel>
            <AlertDialogAction onClick={() => replacement && upload.mutate(replacement)}>Replace</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
