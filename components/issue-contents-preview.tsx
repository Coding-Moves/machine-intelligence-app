const VISIBLE_STORY_COUNT = 5;

export function IssueContentsPreview({ items }: { items: string[] }) {
  const visibleItems = items.slice(0, VISIBLE_STORY_COUNT);
  const remainingItems = items.slice(VISIBLE_STORY_COUNT);

  return (
    <>
      <ul className="divide-line border-line mt-4 divide-y border-y">
        {visibleItems.map((item) => (
          <li key={item} className="text-ink py-3 text-sm leading-6">
            {item}
          </li>
        ))}
      </ul>
      {remainingItems.length ? (
        <details className="border-line border-b">
          <summary className="text-leaf-dark decoration-leaf/50 hover:text-ink cursor-pointer py-3 text-sm font-medium underline underline-offset-4 focus-visible:rounded-sm">
            Read {remainingItems.length} more{" "}
            {remainingItems.length === 1 ? "story" : "stories"}
          </summary>
          <ul className="divide-line divide-y pb-2">
            {remainingItems.map((item) => (
              <li key={item} className="text-ink py-3 text-sm leading-6">
                {item}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
