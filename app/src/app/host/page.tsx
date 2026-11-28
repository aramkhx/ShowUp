import { PageTransition } from "@/components/motion/PageTransition";
import { HostHomeScreen } from "@/components/screens/HostHomeScreen";

export const metadata = { title: "Host · ShowUp" };

export default function HostPage() {
  return (
    <PageTransition>
      <HostHomeScreen />
    </PageTransition>
  );
}
