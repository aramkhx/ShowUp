import { PageTransition } from "@/components/motion/PageTransition";
import { Suspense } from "react";
import { DoorScreen } from "@/components/screens/DoorScreen";

export const metadata = { title: "Door scanner · ShowUp" };

export default function DoorPage({ params }: PageProps<"/host/[event]/door">) {
  return (
    <PageTransition>
    <Suspense fallback={<main className="mx-auto min-h-dvh web:max-w-[430px] bg-night" aria-busy="true" />}>
      <DoorFromParams params={params} />
    </Suspense>
    </PageTransition>
  );
}

async function DoorFromParams({ params }: { params: PageProps<"/host/[event]/door">["params"] }) {
  const { event } = await params;
  return <DoorScreen pda={event} />;
}
