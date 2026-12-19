import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const draft = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const story = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const leftover = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const source = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const hash = "a".repeat(64);

async function prepare() {
  const db = new PGlite();
  await db.exec(`
    create schema storage;
    create table storage.objects (bucket_id text, name text);
    create table public.editions (
      id uuid primary key default gen_random_uuid(), slug text unique, title text not null,
      status text, window_start timestamptz, publish_not_before timestamptz,
      layout jsonb default '{}', editor_note text, editor_note_approved boolean default false,
      tex_hash text, pdf_path text, pdf_tex_hash text, pdf_page_count integer,
      created_at timestamptz default now(), published_at timestamptz
    );
    create table public.stories (
      id uuid primary key, status text, first_seen_at timestamptz, is_ai_related boolean,
      verification jsonb, needs_reprocess boolean, edition_id uuid
    );
    create table public.sources (id uuid primary key, active boolean, trusted boolean);
    create table public.articles (story_id uuid, source_id uuid);
    create table public.runs (
      id uuid default gen_random_uuid(), kind text, started_at timestamptz default now(),
      finished_at timestamptz, ok boolean, details jsonb
    );
  `);
  // Install the original page-count triggers before applying the fix.
  const pageLimitSql = await readFile(
    new URL(
      "../supabase/migrations/202611300001_published_issue_page_limit.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const name of [
    "clear_stale_draft_pdf_page_count",
    "enforce_published_issue_page_limit",
  ]) {
    const start = pageLimitSql.indexOf(
      "create or replace function public." + name,
    );
    const end = pageLimitSql.indexOf("revoke all on function", start);
    await db.exec(pageLimitSql.slice(start, end));
    await db.exec(`create trigger editions_${name} before update on public.editions
      for each row execute function public.${name}()`);
  }
  await db.exec(`
    insert into public.editions (slug, title, status, published_at)
      values ('issue-one', 'First issue', 'published', now() - interval '40 days');
    insert into public.editions (
      id, slug, title, status, window_start, layout, editor_note, editor_note_approved,
      tex_hash, pdf_path, pdf_tex_hash, pdf_page_count
    ) values (
      '${draft}', 'current-draft', 'Living Draft', 'draft', now() - interval '20 days',
      '{"template":{"editorNoteTitle":"Note","editorNoteSubtitle":"Subtitle"},"plan":{"provider":"gemini","warning":null,"items":[{"storyId":"${story}"}]}}',
      'A reviewed editor note that is long enough for publication.', true,
      '${hash}', '${draft}/${hash}.pdf', '${hash}', 12
    );
  `);
  for (const name of [
    "202612190002_fortnightly_publish_cycle.sql",
    "202612190004_final_approved_pdf.sql",
    "202612190005_fix_uploaded_pdf_page_count.sql",
  ]) {
    const sql = await readFile(
      new URL("../supabase/migrations/" + name, import.meta.url),
      "utf8",
    );
    await db.exec(sql.split("revoke all on function")[0]);
  }
  const draftTitle = (
    await db.query("select title from public.editions where id = $1", [draft])
  ).rows[0].title;
  assert.equal(draftTitle, null);
  // The editor sets the title before publishing.
  await db.query(
    "update public.editions set title = 'Second issue' where id = $1",
    [draft],
  );
  await db.exec(`
    insert into public.sources values ('${source}', true, true);
    insert into public.stories values
      ('${story}', 'ready', now() - interval '2 days', true, '{"failed":false}', false, null),
      ('${leftover}', 'candidate', now() - interval '3 days', null, null, true, null);
    insert into public.articles values ('${story}', '${source}');
    insert into public.runs (kind, ok, details)
      values ('ingest', true, '{"scannedTrustedSourceIds":["${source}"]}');
    insert into storage.objects values ('drafts', '${draft}/${hash}.pdf');
  `);
  // A pending candidate must be resolved before publication. It can be a
  // completed candidate that will be archived when the window closes.
  await db.exec(
    `update public.stories set needs_reprocess = false where id = '${leftover}'`,
  );
  return db;
}

for (const sourceType of ["generated", "uploaded"]) {
  test(`${sourceType} publication starts a numbered, clean fortnight`, async () => {
    const db = await prepare();
    try {
      if (sourceType === "uploaded") {
        await db.exec(`
          update public.editions set final_pdf_source = 'uploaded',
            pdf_path = '${draft}/approved-eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.pdf',
            pdf_tex_hash = null where id = '${draft}';
          insert into storage.objects values ('drafts', '${draft}/approved-eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.pdf');
        `);
      }
      await db.query("select public.publish_draft_edition($1)", [draft]);
      const editions = (
        await db.query("select * from public.editions order by issue_number")
      ).rows;
      assert.equal(editions.length, 3);
      assert.deepEqual(
        editions.map((row) => row.issue_number),
        [1, 2, 3],
      );
      const published = editions[1];
      const next = editions[2];
      assert.equal(published.status, "published");
      assert.equal(published.final_pdf_source, sourceType);
      assert.equal(published.pdf_page_count, 12);
      assert.equal(
        published.pdf_path,
        sourceType === "uploaded"
          ? `${draft}/approved-eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.pdf`
          : `${draft}/${hash}.pdf`,
      );
      assert.equal(next.title, null);
      assert.equal(next.status, "draft");
      assert.equal(
        +new Date(next.window_start),
        +new Date(published.published_at),
      );
      assert.equal(
        +new Date(next.publish_not_before) - +new Date(next.window_start),
        14 * 86400000,
      );
      assert.equal(next.editor_note, null);
      assert.equal(next.layout.template.editorNoteTitle, "");
      assert.equal(next.layout.template.editorNoteSubtitle, "");
      const rows = (
        await db.query(
          "select id, status, archived_reason from public.stories order by id",
        )
      ).rows;
      assert.equal(rows[0].status, "published");
      assert.equal(rows[1].status, "archived");
      assert.equal(rows[1].archived_reason, "Previous issue window closed");
    } finally {
      await db.close();
    }
  });
}

test("changing the draft TeX clears a previous approved upload", async () => {
  const db = await prepare();
  try {
    await db.exec(`
      update public.editions set final_pdf_source = 'uploaded',
        pdf_path = '${draft}/approved-eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.pdf',
        pdf_tex_hash = null, pdf_page_count = 12 where id = '${draft}';
      update public.editions set tex_hash = '${"b".repeat(64)}' where id = '${draft}';
    `);
    const row = (
      await db.query(
        "select final_pdf_source, pdf_path, pdf_page_count from public.editions where id = $1",
        [draft],
      )
    ).rows[0];
    assert.deepEqual(row, {
      final_pdf_source: "generated",
      pdf_path: null,
      pdf_page_count: null,
    });
  } finally {
    await db.close();
  }
});
