"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ShiftBoard } from "@/lib/shift";
export default function LiveShift({ board }: { board: ShiftBoard }) {
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const cursor =
    (board.shift ? board.shift.id + "." + board.shift.revision : "none") +
    "." +
    board.clinicalRevision;
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function listen() {
      const result = await fetch("/shift-changes?cursor=" + cursor, {
        cache: "no-store",
        signal: controller.signal,
      }).catch(() => null);
      if (controller.signal.aborted) return;
      setFailed(!result?.ok);
      if (
        result?.status === 200 ||
        result?.status === 401 ||
        result?.status === 403
      )
        router.refresh();
      timer = setTimeout(listen, result?.status === 204 ? 100 : 2500);
    }
    void listen();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [cursor, router]);
  return failed ? (
    <p role="alert" className="notice">
      Live updates unavailable. Refresh to check the latest records and contact
      the care team directly for clinical concerns.
    </p>
  ) : null;
}
