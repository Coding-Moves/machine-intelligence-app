import type { Issue } from "@/lib/types";
import { mockIssue } from "@/lib/data/mock-issues";

type EditionRow = {
  id: string;
  slug: string;
  title: string | null;
  issue_number: number | null;
  in_this_issue: string[] | null;
  pdf_path: string | null;
  cover_path: string | null;
  published_at: string | null;
};

function publicStorageUrl(projectUrl: string, path: string | null) {
  if (!path) return null;
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return projectUrl + "/storage/v1/object/public/issues/" + encodedPath;
}

function toIssue(row: EditionRow, projectUrl: string): Issue {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title ?? "Untitled issue",
    issueNumber: row.issue_number,
    date: row.published_at ?? "",
    inThisIssue: row.in_this_issue ?? [],
    stories: [],
    pdfUrl: row.pdf_path
      ? `/api/issues/${encodeURIComponent(row.slug)}/pdf`
      : null,
    coverUrl: publicStorageUrl(projectUrl, row.cover_path),
    isMock: false,
  };
}

export async function getIssues(): Promise<Issue[]> {
  const rawProjectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const projectUrl = rawProjectUrl?.endsWith("/")
    ? rawProjectUrl.slice(0, -1)
    : rawProjectUrl;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!projectUrl || !anonKey || projectUrl.includes("127.0.0.1")) {
    return [mockIssue];
  }

  try {
    const query = new URL("/rest/v1/editions", projectUrl);
    query.searchParams.set(
      "select",
      "id,slug,title,issue_number,in_this_issue,pdf_path,cover_path,published_at",
    );
    query.searchParams.set("status", "eq.published");
    query.searchParams.set("order", "published_at.desc");

    const response = await fetch(query, {
      headers: {
        apikey: anonKey,
        Authorization: "Bearer " + anonKey,
        Accept: "application/json",
      },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.error("Could not load published editions from Supabase.", {
        status: response.status,
      });
      return [mockIssue];
    }
    const rows = (await response.json()) as EditionRow[];
    if (!rows.length) return [mockIssue];
    return rows.map((row) => toIssue(row, projectUrl));
  } catch (error) {
    console.error("Published edition lookup failed.", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return [mockIssue];
  }
}

export async function getIssue(slug: string): Promise<Issue | null> {
  const issues = await getIssues();
  return issues.find((issue) => issue.slug === slug) ?? null;
}

export async function getIssuesPage(
  from: number,
  to: number,
): Promise<{ issues: Issue[]; total: number }> {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!projectUrl || !key || projectUrl.includes("127.0.0.1")) {
    return { issues: from === 0 ? [mockIssue] : [], total: 1 };
  }
  const query = new URL("/rest/v1/editions", projectUrl);
  query.searchParams.set(
    "select",
    "id,slug,title,issue_number,in_this_issue,pdf_path,cover_path,published_at",
  );
  query.searchParams.set("status", "eq.published");
  query.searchParams.set("order", "published_at.desc,id.asc");
  query.searchParams.set("offset", String(from));
  query.searchParams.set("limit", String(to - from + 1));
  try {
    const response = await fetch(query, {
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        Accept: "application/json",
        Prefer: "count=exact",
      },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Could not load the issue archive.");
    const rows = (await response.json()) as EditionRow[];
    const count = Number(response.headers.get("content-range")?.split("/")[1]);
    return {
      issues: rows.map((row) => toIssue(row, projectUrl)),
      total: Number.isFinite(count) ? count : rows.length,
    };
  } catch {
    return { issues: from === 0 ? [mockIssue] : [], total: 1 };
  }
}
