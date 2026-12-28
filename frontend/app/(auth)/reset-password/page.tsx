import Link from "next/link";
import { AuthHeading } from "@/components/auth/AuthFields";
import NewPassword from "@/components/auth/NewPassword";
export default function Reset() {
  return (
    <>
      <AuthHeading title="Reset password">
        Use the code from your link or administrator. It expires in 15 minutes.
      </AuthHeading>
      <NewPassword />
      <p className="cf-switch">
        <Link href="/forgot-password">Request a new link</Link>
      </p>
    </>
  );
}
