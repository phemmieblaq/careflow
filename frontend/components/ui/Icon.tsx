"use client";
import "../dashboard.css";
import Image from "next/image";
export default function Icon({ name }: { name: string }) {
  return <Image src={`/hca/${name}.svg`} width={20} height={20} alt="" />;
}
