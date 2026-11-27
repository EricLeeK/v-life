import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

type SchemaTables = Database["public"]["Tables"];
export type RecordTable = {
  [Name in keyof SchemaTables]: SchemaTables[Name]["Row"] extends { id: string } ? Name : never;
}[keyof SchemaTables];

export async function deleteRecordById(table: RecordTable, id: string) {
  const source = supabase.from(table);
  const { data, error } = await source.delete().eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  if (data) return;
  // A previous request may already have deleted this row before its acknowledgement was lost.
  const check = await source.select("id").eq("id", id).maybeSingle();
  if (check.error) throw check.error;
  if (check.data) throw new Error("Record still exists");
}

/** Remove only the acknowledged row from list caches. Summary queries refetch separately. */
export async function removeConfirmedRow(client: QueryClient, queryKey: QueryKey, id: string) {
  await client.cancelQueries({ queryKey }, { revert: false });
  client.setQueriesData<unknown>({ queryKey }, (current: unknown) =>
    Array.isArray(current) ? current.filter(row => row.id !== id) : current
  );
  void client.invalidateQueries({ queryKey });
}
