import { Suspense } from "react";
import { EventScreen, EventSkeleton } from "@/components/screens/EventScreen";

export const metadata = { title: "Event · ShowUp" };

export default function EventPage({ params }: PageProps<"/e/[event]">) {
  return (
    <Suspense fallback={<EventSkeleton />}>
      <EventFromParams params={params} />
    </Suspense>
  );
}

async function EventFromParams({ params }: { params: PageProps<"/e/[event]">["params"] }) {
  const { event } = await params;
  return <EventScreen pda={event} />;
}
