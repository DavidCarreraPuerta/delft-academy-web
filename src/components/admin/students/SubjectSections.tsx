import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FIRST_SUBJECT } from "./subjects";

interface SubjectSectionsProps<TSubject> {
  subjects: TSubject[];
  children: (subject: TSubject) => ReactNode;
}

/** A row of subjects, with the content of one of them below. */
export function SubjectSections<TSubject extends { name: string }>({
  subjects,
  children,
}: SubjectSectionsProps<TSubject>) {
  const contentId = useId();
  const [openName, setOpenName] = useState<string | null>(FIRST_SUBJECT);
  const open = subjects.find(({ name }) => name === openName);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {subjects.map(({ name }) => {
          const isOpen = name === open?.name;
          return (
            <button
              key={name}
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? contentId : undefined}
              onClick={() => setOpenName(isOpen ? null : name)}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-left text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2",
                isOpen ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-900 hover:bg-slate-200",
              )}
            >
              {name}
              <ChevronDown className={cn("h-4 w-4 shrink-0", !isOpen && "-rotate-90")} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {open && (
        <div key={open.name} id={contentId}>
          {children(open)}
        </div>
      )}
    </div>
  );
}
