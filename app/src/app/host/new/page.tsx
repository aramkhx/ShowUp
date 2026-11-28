import { PageTransition } from "@/components/motion/PageTransition";
import { Suspense } from "react";
import { CreateEventScreen } from "@/components/screens/CreateEventScreen";

export const metadata = { title: "New event · ShowUp" };

// The form's default date comes from the current time, so it renders per request.
export default function NewEventPage() {
  return (
    <PageTransition>
    <Suspense fallback={<main className="mx-auto min-h-dvh web:max-w-[430px]" aria-busy="true" />}>
      <CreateEventScreen />
    </Suspense>
    </PageTransition>
  );
}
