"use client";
import "../dashboard.css";
import Link from "next/link";
import Image from "next/image";
import { useRef } from "react";
import Icon from "../ui/Icon";
type HeaderProps = {
  role: string;
  name?: string;
  ward: string;
  account: string;
  email: string;
};
export default function Header({
  role,
  ward,
  account,
  email,
  name,
}: HeaderProps) {
  const profile = useRef<HTMLDialogElement>(null);
  return (
    <>
      <header className="hca-header flex items-center justify-between gap-2 flex-wrap bg-white border-b border-[#e8e8e8] min-h-[65px] px-4 lg:px-8 py-3">
        <button
          className="flex items-center gap-2"
          onClick={() => profile.current?.showModal()}
        >
          <span className="size-8 shrink-0 rounded-full bg-[#190eb4]" />
          {role}
          <Icon name="DownRegular" />
        </button>
        <div className="hca-account flex items-center gap-3">
          <span className="text-base text-[#292929]">{ward}</span>
          <Image
            src="/hca/Line1.svg"
            width={16}
            height={1}
            alt=""
            className="-rotate-90 -mx-2"
          />
          <span>{account}</span>
          <button
            className="flex items-center gap-1 text-xs sm:ml-7"
            onClick={() => profile.current?.showModal()}
          >
            <span className="hidden sm:inline">{email}</span>
            <span className="sm:hidden">Account</span>
            <Icon name="DownRegular" />
          </button>
        </div>
      </header>
      <dialog className="hca-modal" ref={profile} aria-label="Account">
        <p>
          {role} · {ward}
        </p>
        <p>
          {name} · {account}
        </p>
        <p>{email}</p>
        <nav className="demo-links" aria-label="Switch demo">
          <Link href="/">HCA demo</Link>
          <Link href="/nurse">Nurse demo</Link>
          <Link href="/admin">Admin demo</Link>
          <Link href="/login">Exit demo</Link>
        </nav>
        <button onClick={() => profile.current?.close()}>Close</button>
      </dialog>
    </>
  );
}
