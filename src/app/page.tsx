import { Directory, type SearchParams } from "@/components/directory";
export const dynamic = "force-dynamic";
export const metadata = { title: "دليل المراكز والأطباء" };
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Directory searchParams={searchParams} />;
}
