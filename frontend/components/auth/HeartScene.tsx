"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, useEffect } from "react";
import { MathUtils, type Group } from "three";
import { buildHeart } from "./heartGeometry";

type SceneProps = {
  paused: boolean;
  angle: number;
  onReady: () => void;
  onFailure: () => void;
};

function Heart({ paused, angle, onReady }: Omit<SceneProps, "onFailure">) {
  const heart = useRef<Group>(null);
  const time = useRef(0);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  }, [angle, paused, invalidate]);
  const { mesh, vessels } = useMemo(() => buildHeart(), []);
  useEffect(
    () => () => {
      mesh.dispose();
      vessels.dispose();
    },
    [mesh, vessels],
  );
  useEffect(() => {
    const frame = requestAnimationFrame(onReady);
    return () => cancelAnimationFrame(frame);
  }, [onReady]);
  useFrame((_, delta) => {
    const g = heart.current;
    if (!g) return;
    const dt = Math.min(delta, 0.06);
    if (!paused) time.current += dt;
    const t = time.current;
    const phase = t % 1.2;
    const beat =
      Math.exp(-((phase - 0.18) ** 2) / 0.004) +
      0.5 * Math.exp(-((phase - 0.39) ** 2) / 0.006);
    g.scale.setScalar(1 + 0.035 * beat);
    g.rotation.y = paused
      ? angle + 0.42 * Math.sin(t * 0.48)
      : MathUtils.damp(g.rotation.y, angle + 0.42 * Math.sin(t * 0.48), 7, dt);
    g.rotation.x = 0.08 + 0.05 * Math.sin(t * 0.71);
  });
  return (
    <group ref={heart} rotation={[0, 0, 0.16]}>
      <mesh geometry={mesh}>
        <shaderMaterial
          vertexShader={`
 varying vec3 n;
 varying vec3 pos;
 void main(){n=normalMatrix*normal;pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `}
          fragmentShader={`
 varying vec3 n; varying vec3 pos;
 void main(){
 vec3 normal=normalize(n);
 float rim=pow(1.-abs(normal.z),2.);
 float light=max(0.,dot(normal,normalize(vec3(-.6,.85,.46))));
 vec3 base=mix(vec3(.012,.085,.28),vec3(.02,.53,.66),smoothstep(-1.7,1.4,pos.y-.6*pos.x));
 gl_FragColor=vec4(base*(.33+.73*light)+rim*vec3(.18,.76,.86),1.);
 }
 `}
        />
      </mesh>
      <mesh geometry={mesh}>
        <meshBasicMaterial
          wireframe
          color="#62eeff"
          transparent
          opacity={0.34}
          depthWrite={false}
        />
      </mesh>
      <points geometry={mesh}>
        <pointsMaterial
          color="#bffffc"
          size={0.016}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </points>
      <mesh geometry={vessels}>
        <meshBasicMaterial color="#80fff0" />
      </mesh>
    </group>
  );
}

export default function HeartScene({ onFailure, ...props }: SceneProps) {
  return (
    <Canvas
      frameloop={props.paused ? "demand" : "always"}
      dpr={[1, 1.6]}
      camera={{ position: [0, 0.06, 7], fov: 36 }}
      gl={{ alpha: true, antialias: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", onFailure, {
          once: true,
        });
      }}
    >
      <Heart {...props} />
    </Canvas>
  );
}
