type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
type List<T> = Page<T> & {
  order(column: string): { range(start: number, end: number): Page<T> };
};

// Supabase caps an unpaged list at 1000 rows. Re-read a full page with an
// explicit id tie-breaker before continuing so equal dates do not skip rows.
export async function readRecordList<T>(query: List<T>): Promise<T[]> {
  const first = await query;
  if (first.error) throw first.error;
  if (!first.data || first.data.length < 1000) return first.data ?? [];
  const ordered = query.order("id");
  const rows: T[] = [];
  for (let start = 0; ; start += 500) {
    const page = await ordered.range(start, start + 499);
    if (page.error) throw page.error;
    rows.push(...(page.data ?? []));
    if (!page.data || page.data.length < 500) return rows;
  }
}
