import type { Metadata } from "next";
import { HostSession } from "@/features/lobby/components/host-session";

export const metadata: Metadata = { title: "Live game" };

export default async function HostSessionPage({ params }: PageProps<"/host/sessions/[sessionId]">) {
  const { sessionId } = await params;
  return <HostSession sessionId={sessionId} />;
}
