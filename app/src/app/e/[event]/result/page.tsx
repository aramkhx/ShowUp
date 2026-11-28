import { Suspense } from "react";
import { AfterEventScreen, AfterEventSkeleton } from "@/components/screens/AfterEventScreen";

export const metadata = { title: "How it went · ShowUp" };

export default function ResultPage({ params }: PageProps<"/e/[event]/result">) {
  return (
    <Suspense fallback={<AfterEventSkeleton />}>
      <ResultFromParams params={params} />
    </Suspense>
  );
}

async function ResultFromParams({ params }: { params: PageProps<"/e/[event]/result">["params"] }) {
  const { event } = await params;
  return <AfterEventScreen pda={event} />;
}
