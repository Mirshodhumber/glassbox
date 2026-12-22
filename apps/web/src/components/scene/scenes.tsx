"use client";

import dynamic from "next/dynamic";

/**
 * The 3D scenes, each loaded only when it is about to render. Station pages import these, never the
 * scene modules directly, so three.js stays out of the page's main bundle and is never fetched on
 * phones or in browsers without WebGL.
 */
const loading = () => <div aria-hidden className="h-full w-full animate-pulse bg-white/[0.03]" />;

export const DataScene = dynamic(() => import("./DataScene"), { ssr: false, loading });
export const CleanScene = dynamic(() => import("./CleanScene"), { ssr: false, loading });
export const FeaturesScene = dynamic(() => import("./FeaturesScene"), { ssr: false, loading });
export const TrainScene = dynamic(() => import("./TrainScene"), { ssr: false, loading });
export const EvaluateScene = dynamic(() => import("./EvaluateScene"), { ssr: false, loading });
export const PredictScene = dynamic(() => import("./PredictScene"), { ssr: false, loading });
export const NetworkScene = dynamic(() => import("./NetworkScene"), { ssr: false, loading });
