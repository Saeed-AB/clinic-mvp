import { Directory, type SearchParams } from "@/components/directory";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: SearchParams }) {
  return <Directory slug={(await params).slug} searchParams={searchParams} />;
}
