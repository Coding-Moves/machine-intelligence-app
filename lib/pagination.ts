export type PageParams = Record<string, string | string[] | undefined>;

function positive(value: string | string[] | undefined, fallback: number) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const number = Number(raw);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

export function pagination(params: PageParams) {
  const page = Math.min(positive(params.page, 1), 100000);
  const pageSize = Math.min(positive(params.pageSize, 20), 50);
  const from = (page - 1) * pageSize;
  return { page, pageSize, from, to: from + pageSize - 1 };
}
