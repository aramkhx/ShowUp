import { PageTransition } from "@/components/motion/PageTransition";
import { TicketsScreen } from "@/components/screens/TicketsScreen";

export const metadata = { title: "Tickets · ShowUp" };

export default function TicketsPage() {
  return (
    <PageTransition>
      <TicketsScreen />
    </PageTransition>
  );
}
