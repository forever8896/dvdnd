import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildRaiseMetadata, loadRaiseCardData } from "@/lib/raise-og";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const card = await loadRaiseCardData(id);
  return buildRaiseMetadata(card);
}

export default function RaiseLayout({ children }: { children: ReactNode }) {
  return children;
}
