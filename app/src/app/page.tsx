import { PageTransition } from "@/components/motion/PageTransition";
import { Home } from "@/components/screens/Home";

export default function Page() {
  return (
    <PageTransition>
      <Home />
    </PageTransition>
  );
}
