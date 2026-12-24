"use client";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

const HeartScene = dynamic(() => import("./HeartScene"), { ssr: false });
class SceneBoundary extends Component<{
  children: ReactNode;
  onFailure: () => void;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function HeartDisplay() {
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [angle, setAngle] = useState(0);
  const drag = useRef<number | null>(null);
  const onFailure = useCallback(() => setFailed(true), []);
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setEnabled(!media.matches);
      setReady(false);
    };
    if (
      !media.matches &&
      !document.createElement("canvas").getContext("webgl2")
    )
      return;
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const interactive = enabled && !failed;
  const live = interactive && ready;
  return (
    <div className="heart-display" data-motion={live && !paused}>
      <div className="heart-orbit" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div
        className="heart-stage"
        role={live ? "group" : undefined}
        aria-label={
          live
            ? "3D heart. Drag or use left and right arrows to rotate."
            : undefined
        }
        tabIndex={live ? 0 : undefined}
        onPointerDown={(e) => {
          if (!live) return;
          drag.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          if (drag.current === null) return;
          const dx = e.clientX - drag.current;
          drag.current = e.clientX;
          setAngle((a) => a + dx * 0.014);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            setAngle((a) => a + (e.key === "ArrowLeft" ? -0.35 : 0.35));
          }
        }}
      >
        {!live && (
          <Image
            src="/auth/heart.png"
            loading="eager"
            unoptimized
            alt=""
            fill
            className="object-contain"
          />
        )}
        {interactive && (
          <SceneBoundary onFailure={onFailure}>
            <HeartScene
              paused={paused}
              angle={angle}
              onReady={onReady}
              onFailure={onFailure}
            />
          </SceneBoundary>
        )}
      </div>
      <div className="heart-controls">
        {live && (
          <>
            <span>Drag to rotate</span>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume animation" : "Pause animation"}
            >
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <path
                  d={paused ? "M5 3L17 10 5 17Z" : "M5 3h3v14H5zM12 3h3v14h-3z"}
                />
              </svg>
            </button>
          </>
        )}
      </div>
      <svg
        className="pulse-trace"
        aria-hidden="true"
        viewBox="0 0 600 84"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          id="pulse-line"
          d="M0 46H91q10 0 16-6t15 6h19l6 8 8-43 9 62 9-27h23q12-22 28 0h94q10 0 16-6t15 6h19l6 8 8-43 9 62 9-27h23q12-22 28 0H600"
          stroke="currentColor"
          opacity=".32"
        />
        <use
          href="#pulse-line"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="125 720"
        />
      </svg>
    </div>
  );
}
