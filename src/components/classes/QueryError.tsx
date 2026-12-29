import { Button } from "@/components/ui/button";

interface QueryErrorProps {
  message: string;
  onRetry: () => void;
}

export function QueryError({ message, onRetry }: QueryErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <p>{message}</p>
      <Button size="sm" variant="navy" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
