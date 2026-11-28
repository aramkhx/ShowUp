import { PageTransition } from "@/components/motion/PageTransition";
import { AdminScreen } from "@/components/screens/AdminScreen";

export const metadata = { title: "Admin · ShowUp" };

export default function AdminPage() {
  return (
    <PageTransition>
      <AdminScreen />
    </PageTransition>
  );
}
