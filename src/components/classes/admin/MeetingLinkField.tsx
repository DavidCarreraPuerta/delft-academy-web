import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Same rule as the database: empty, or an http(s) address. */
export function isValidMeetingLink(value: string) {
  const link = value.trim();
  return link === "" || /^https?:\/\/\S+$/i.test(link);
}

interface MeetingLinkFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  showError: boolean;
}

export function MeetingLinkField({ id, label, value, onChange, showError }: MeetingLinkFieldProps) {
  const invalid = showError && !isValidMeetingLink(value);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="url"
        value={value}
        maxLength={500}
        placeholder="https://"
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
      />
      {invalid && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-red-700">
          Please enter a link that starts with http:// or https://.
        </p>
      )}
    </div>
  );
}
