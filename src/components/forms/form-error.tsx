import Link from "next/link";
import type { FormState } from "@/lib/actions/result";
import { Alert } from "@/components/ui/alert";

/** Inline error of a failed form submission (plan limit errors get an upgrade link). */
export function FormError({ state }: { state: FormState<object> }) {
  if (!state || state.ok) return null;
  const planLimit = state.code === "plan_limit_reached";
  return (
    <Alert tone={planLimit ? "warning" : "danger"} title={state.error}>
      {state.detail && !planLimit ? <p>{state.detail}</p> : null}
      {planLimit ? (
        <p>
          <Link href="/settings/billing" className="font-medium underline underline-offset-2">
            Ver planos e fazer upgrade
          </Link>
        </p>
      ) : null}
    </Alert>
  );
}
