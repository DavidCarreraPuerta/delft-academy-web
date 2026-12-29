import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Student } from "@/components/classes/admin/useStudents";
import { Button } from "@/components/ui/button";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { findSharedNames, searchStudents } from "./studentSearch";

interface StudentPickerProps {
  students: Student[];
  selected?: Student;
  onSelect: (studentId: string) => void;
}

/** A dropdown with all names that can be typed in to filter. */
export function StudentPicker({ students, selected, onSelect }: StudentPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const found = useMemo(() => searchStudents(students, search), [students, search]);
  const sharedNames = useMemo(() => findSharedNames(students), [students]);

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-auto min-h-11 w-full max-w-xl justify-between whitespace-normal bg-white text-left text-base"
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {selected ? (
              <>
                <span className="sr-only">Chosen student:</span> {selected.name}
              </>
            ) : (
              "Choose a student"
            )}
          </span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Choose a student" className="w-[--radix-popover-trigger-width] p-0">
        {/* The filter of Command itself looks at letters in any place, and sorts by its own score. */}
        <Command shouldFilter={false} label="Search by name">
          <CommandInput value={search} onValueChange={setSearch} placeholder="Type a name" className="text-base" />
          <CommandList label="Students">
            {found.map((student) => (
              <CommandItem
                key={student.id}
                value={student.id}
                onSelect={() => {
                  setIsOpen(false);
                  onSelect(student.id);
                }}
                className="min-h-11 justify-between text-base"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {student.name}
                  {sharedNames.has(student.id) && student.email && (
                    <>
                      {" "}
                      <span className="block text-sm">{student.email}</span>
                    </>
                  )}
                </span>{" "}
                <span className="shrink-0 text-sm font-bold">{student.isActive ? "Active" : "Inactive"}</span>
              </CommandItem>
            ))}
          </CommandList>
          <p role="status" className={found.length === 0 ? "p-4 text-sm" : "sr-only"}>
            {found.length === 0
              ? "No student with this name."
              : `${found.length} ${found.length === 1 ? "student" : "students"}`}
          </p>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
