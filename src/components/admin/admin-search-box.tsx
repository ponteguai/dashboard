import { Search } from "lucide-react";
import { ADMIN_SEARCH_MAX } from "@/lib/domain/admin-search";

/** Global search of the back-office header: a plain GET form to `/admin/search` (works without JavaScript). */
export function AdminSearchBox() {
  return (
    <form method="get" action="/admin/search" role="search" aria-label="Busca global da administração" className="relative w-full min-w-0 sm:w-72">
      <label htmlFor="admin-search-q" className="sr-only">
        Buscar empresa, loja, domínio, e-mail ou ID
      </label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id="admin-search-q"
        name="q"
        type="search"
        required
        minLength={2}
        maxLength={ADMIN_SEARCH_MAX}
        placeholder="Loja, domínio, e-mail ou ID"
        autoComplete="off"
        className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-amber-500"
      />
    </form>
  );
}
