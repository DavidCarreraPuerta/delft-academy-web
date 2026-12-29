import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

export function MeetingLink({ href, className }: { href: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 text-sm font-bold text-slate-900 transition-colors hover:bg-orange-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a6d6] focus-visible:ring-offset-2",
        className,
      )}
    >
      <ExternalLink className="h-4 w-4" aria-hidden="true" />
      Join meeting
    </a>
  );
}
