import type { SupabaseClient } from "@supabase/supabase-js";
import type { CenterData } from "../../domain/center";
import { todayAden } from "../../domain/dates";
export async function centerData(db: SupabaseClient): Promise<CenterData> {
  const since = new Date(Date.parse(todayAden()) - 86400000).toISOString().slice(0, 10);
  const results = await Promise.all([
    db.from("centers").select("id,name,phone,address,city,area,map_url,slug,published").single(),
    db.from("clinics").select("*").order("name"),
    db.from("doctors").select("*").order("name"),
    db.from("doctor_clinics").select("doctor_id,clinic_id"),
    db.from("service_clinics").select("service_id,clinic_id"),
    db.from("services").select("id,available_in_all"),
    db.from("schedules").select("*").order("weekday"),
    db.from("schedule_exceptions").select("*").gte("day", since).order("day"),
  ]);
  for (const result of results) if (result.error) throw result.error;
  const [center, clinics, doctors, links, scope, catalog, slots, exceptions] = results.map((r) => r.data);
  return { center, clinics, doctors, links, scope, catalog, slots, exceptions } as CenterData;
}
