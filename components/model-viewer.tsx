"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

let loader: Promise<unknown> | null = null;

/** Loads the model-viewer web component once, in the browser only. */
function loadModelViewer(): Promise<unknown> {
  loader ??= import("@google/model-viewer");
  return loader;
}

export function useModelViewerReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadModelViewer().then(() => {
      if (active) {
        setReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  return ready;
}

/** True when the browser can draw 3D. Without WebGL, model-viewer loads the dish but draws nothing. */
function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

type DishModelProps = {
  src: string;
  /** USDZ for iPhone AR Quick Look; without it the phone converts the GLB itself. */
  iosSrc?: string;
  /** Image shown while the model loads. */
  poster?: string;
  alt: string;
  className?: string;
  /** Show the AR button and let the dish be placed on a real table at real size. */
  ar?: boolean;
  autoRotate?: boolean;
  lazy?: boolean;
  children?: ReactNode;
};

/** Rotatable 3D dish. With `ar`, phones can place it on the table through the camera. */
export function DishModel({ src, iosSrc, poster, alt, className, ar = false, autoRotate = true, lazy = false, children }: DishModelProps) {
  const ready = useModelViewerReady();
  // On the server this is false; in a browser without WebGL it starts true. Both render the same photo
  // until model-viewer has loaded, so the first paint matches.
  const [failed, setFailed] = useState(() => typeof document !== "undefined" && !supportsWebGL());
  // A missing file, a lost WebGL context or a phone without 3D would otherwise leave an empty box.
  const watchErrors = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return;
    }
    const onError = () => setFailed(true);
    element.addEventListener("error", onError);
    return () => element.removeEventListener("error", onError);
  }, []);

  if (failed || !src || !ready) {
    return (
      <div className={className}>
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt={alt} className="size-full object-contain p-6" />
        ) : null}
      </div>
    );
  }
  return (
    <model-viewer
      ref={watchErrors}
      src={src}
      ios-src={iosSrc}
      poster={poster}
      alt={alt}
      className={className}
      camera-controls
      auto-rotate={autoRotate || undefined}
      auto-rotate-delay={0}
      rotation-per-second="20deg"
      camera-orbit="30deg 62deg auto"
      min-camera-orbit="auto 0deg auto"
      max-camera-orbit="auto 85deg auto"
      shadow-intensity={1}
      shadow-softness={0.8}
      exposure={1}
      environment-image="neutral"
      interaction-prompt="none"
      touch-action="pan-y"
      loading={lazy ? "lazy" : "auto"}
      ar={ar || undefined}
      ar-modes="webxr scene-viewer quick-look"
      ar-scale="fixed"
      ar-placement="floor"
    >
      {children}
    </model-viewer>
  );
}
