import { PageTransition } from "@/components/motion/PageTransition";
import { Suspense } from "react";
import { HostEventScreen, HostEventSkeleton } from "@/components/screens/HostEventScreen";

export const metadata = { title: "Host · ShowUp" };

export default function HostEventPage({ params }: PageProps<"/host/[event]">) {
  return (
    <PageTransition>
    <Suspense fallback={<HostEventSkeleton />}>
      <HostEventFromParams params={params} />
    </Suspense>
    </PageTransition>
  );
}

async function HostEventFromParams({ params }: { params: PageProps<"/host/[event]">["params"] }) {
  const { event } = await params;
  return <HostEventScreen pda={event} />;
}
