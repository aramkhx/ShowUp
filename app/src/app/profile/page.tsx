import { PageTransition } from "@/components/motion/PageTransition";
import { ProfileScreen } from "@/components/screens/ProfileScreen";

export const metadata = { title: "Profile · ShowUp" };

export default function ProfilePage() {
  return (
    <PageTransition>
      <ProfileScreen />
    </PageTransition>
  );
}
