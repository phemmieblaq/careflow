import { Suspense } from "react";
import LoginForm from "./LoginForm";
export const metadata = { title: "Log in | CareFlow" };
export default function LoginPage() {
  return (
    <Suspense fallback={<p>Loading sign-in…</p>}>
      <LoginForm />
    </Suspense>
  );
}
