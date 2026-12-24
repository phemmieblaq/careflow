import { Suspense, type ReactNode } from "react";
import WardShell from "@/components/ward/WardShell";
import PreferencesProvider from "@/components/workspace/preferences";
import { Skeleton } from "@/components/workspace/Skeleton";
import "./ward.css";
import "./workspace.css";
export const metadata = { title: "CareFlow | Ward demo" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton />}>
      <PreferencesProvider>
        <WardShell>{children}</WardShell>
      </PreferencesProvider>
    </Suspense>
  );
}
