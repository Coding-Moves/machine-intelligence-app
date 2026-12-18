import Link from "next/link";
import type { PageParams } from "@/lib/pagination";

export function Pagination({
  path,
  params,
  page,
  pageSize,
  total,
}: {
  path: string;
  params: PageParams;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (next: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string" && key !== "page") query.set(key, value);
    }
    query.set("page", String(next));
    return path + "?" + query.toString();
  };
  if (pages === 1 && page === 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className="mt-6 flex items-center gap-4 text-sm"
    >
      {page > 1 && (
        <Link className="underline" href={href(Math.min(page - 1, pages))}>
          Previous
        </Link>
      )}
      <span>
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link className="underline" href={href(page + 1)}>
          Next
        </Link>
      )}
    </nav>
  );
}
