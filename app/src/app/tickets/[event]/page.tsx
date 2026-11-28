import { Suspense } from "react";
import { TicketScreen, TicketSkeleton } from "@/components/screens/TicketScreen";

export const metadata = { title: "Your ticket · ShowUp" };

export default function TicketPage({ params }: PageProps<"/tickets/[event]">) {
  return (
    <Suspense fallback={<TicketSkeleton />}>
      <TicketFromParams params={params} />
    </Suspense>
  );
}

async function TicketFromParams({ params }: { params: PageProps<"/tickets/[event]">["params"] }) {
  const { event } = await params;
  return <TicketScreen pda={event} />;
}
