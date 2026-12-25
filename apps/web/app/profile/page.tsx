import { ProfileDetails } from "@/features/profile/components/profile-details";
import { ProfileMenu } from "@/features/profile/components/profile-menu";

export default function ProfilePage() {
  return (
    <main className="detail">
      <ProfileDetails />
      <ProfileMenu />
    </main>
  );
}
