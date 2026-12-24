"use client";
import { useMemo, useEffect } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import { Canvas } from "@react-three/fiber";
import type { Patient } from "../dashboard/types";
function BedLabel({ text }: { text: string }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#092d46";
    ctx.beginPath();
    ctx.roundRect(0, 0, 256, 96, 24);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 54px sans-serif";
    ctx.fillText(text, 128, 50, 232);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [text]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <sprite position={[0, 1.56, -1]} scale={[1.37, 0.52, 1]}>
      <spriteMaterial map={map} transparent depthWrite={false} />
    </sprite>
  );
}
function Bed({
  p,
  x,
  z,
  onPick,
}: {
  p: Patient;
  x: number;
  z: number;
  onPick: (id: string) => void;
}) {
  const status = p.highlightScore
    ? "#eb6e66"
    : p.active
      ? "#eca637"
      : "#14a99b";
  return (
    <group
      position={[x, 0, z]}
      onClick={(e) => {
        e.stopPropagation();
        onPick(p.id);
      }}
    >
      <mesh position={[0, 0.28, 0]}>
        <boxGeometry args={[1.35, 0.26, 2.25]} />
        <meshStandardMaterial color="#285476" />
      </mesh>
      <mesh position={[0, 0.51, 0]}>
        <boxGeometry args={[1.26, 0.21, 2.12]} />
        <meshStandardMaterial color="#f4fcff" />
      </mesh>
      <mesh position={[0, 0.66, -0.7]}>
        <boxGeometry args={[0.96, 0.15, 0.46]} />
        <meshStandardMaterial color="#bee4ef" />
      </mesh>
      <mesh position={[0, 0.64, 0.38]}>
        <boxGeometry args={[1.28, 0.1, 1.3]} />
        <meshStandardMaterial color={status} />
      </mesh>
      <mesh position={[0, 0.59, -1.1]}>
        <boxGeometry args={[1.36, 0.9, 0.12]} />
        <meshStandardMaterial color="#476987" />
      </mesh>
      <BedLabel text={p.bed?.split(" · ").at(-1) ?? p.id} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.67, 0.72, -0.16]}>
            <boxGeometry args={[0.055, 0.085, 1.28]} />
            <meshStandardMaterial color="#56819a" />
          </mesh>
          {[-0.75, 0.4].map((z) => (
            <mesh key={z} position={[side * 0.67, 0.58, z]}>
              <boxGeometry args={[0.055, 0.28, 0.06]} />
              <meshStandardMaterial color="#56819a" />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[1.12, 0.18, 1.79]} />
        <meshStandardMaterial color="#46647b" />
      </mesh>
      <mesh position={[0, 1.08, -1.08]}>
        <sphereGeometry args={[0.11, 14, 12]} />
        <meshBasicMaterial color={status} />
      </mesh>
    </group>
  );
}
export default function WardScene({
  patients,
  onPick,
  angle,
}: {
  patients: Patient[];
  onPick: (id: string) => void;
  angle: number;
}) {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [0, 9, 9], fov: 46 }}
      fallback={<p>3D unavailable. Use the bed list below.</p>}
    >
      <ambientLight intensity={1.9} />
      <directionalLight position={[4, 8, 4]} intensity={2.1} />
      <group rotation={[0, angle, 0]}>
        <mesh position={[0, -0.08, 0]}>
          <boxGeometry args={[9, 0.14, 7.6]} />
          <meshStandardMaterial color="#a6c7d7" />
        </mesh>
        <mesh position={[0, 0.002, 0]}>
          <boxGeometry args={[9, 0.02, 0.64]} />
          <meshStandardMaterial color="#deeef5" />
        </mesh>
        {[-4.45, 4.45].map((x) => (
          <mesh key={x} position={[x, 0.19, 0]}>
            <boxGeometry args={[0.1, 0.42, 7.6]} />
            <meshStandardMaterial color="#658ba1" />
          </mesh>
        ))}
        {patients.map((p, i) => (
          <Bed
            key={p.id}
            p={p}
            x={((i % 4) - 1.5) * 2.13}
            z={i < 4 ? -1.9 : 1.9}
            onPick={onPick}
          />
        ))}
      </group>
    </Canvas>
  );
}
