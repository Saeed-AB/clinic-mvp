"use client";

import { useParams, useRouter } from "next/navigation";
import { VisitDetailsContent } from "@/components/visits/visit-details-content";

export default function VisitDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  return <VisitDetailsContent id={id} onBack={() => router.back()} />;
}
