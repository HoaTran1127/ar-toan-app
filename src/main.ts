import * as THREE from "three";
import { WebcamMediaPipeProvider } from "./spatial/providers/WebcamMediaPipeProvider";
import type { SpatialHandFrame } from "./spatial/types";

interface SpatialBridge {
  onSpatialFrames(frames: SpatialHandFrame[]): void;
  setCameraActive(active: boolean): void;
  setCameraStatus(message: string): void;
  updateCameraPresentation(): void;
  initializeScene(threeModule: typeof THREE): Promise<void>;
}

declare global {
  interface Window {
    arMathBridge: SpatialBridge;
    spatialCamera: { start(): Promise<void>; stop(): void; toggle(): Promise<void> };
    THREE: typeof THREE;
  }
}

const provider = new WebcamMediaPipeProvider();
const video = document.getElementById("cam") as HTMLVideoElement;
const preview = document.getElementById("camPreview") as HTMLVideoElement;
const skeleton = document.getElementById("skeletonCanvas") as HTMLCanvasElement;
const context = skeleton.getContext("2d");
let cameraGeneration = 0;
let cameraStarting = false;
const connections: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
  [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function resizeSkeleton(): void {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  skeleton.width = Math.round(window.innerWidth * ratio);
  skeleton.height = Math.round(window.innerHeight * ratio);
  skeleton.style.width = `${window.innerWidth}px`;
  skeleton.style.height = `${window.innerHeight}px`;
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function drawSkeleton(hands: SpatialHandFrame[]): void {
  if (!context) return;
  context.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const mirrorEnabled = document.getElementById("btnMirror")?.classList.contains("active") ?? true;
  for (const hand of hands) {
    const points = hand.joints.map(point => ({
      x: (mirrorEnabled ? (1 - (point.x + 1) / 2) : (point.x + 1) / 2) * window.innerWidth,
      y: (1 - (point.y + 1) / 2) * window.innerHeight,
    }));
    context.lineWidth = 2;
    context.strokeStyle = hand.gesture === "pinch" || hand.gesture === "two_hand_scale"
      ? "rgba(255, 209, 102, .95)"
      : "rgba(118, 228, 209, .8)";
    context.fillStyle = context.strokeStyle;
    context.beginPath();
    for (const [from, to] of connections) {
      context.moveTo(points[from].x, points[from].y);
      context.lineTo(points[to].x, points[to].y);
    }
    context.stroke();
    for (const point of points) {
      context.beginPath();
      context.arc(point.x, point.y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }
}

async function startCamera(): Promise<void> {
  if (cameraStarting || video.srcObject) return;
  cameraStarting = true;
  const generation = ++cameraGeneration;
  window.arMathBridge.setCameraStatus("Đang kết nối camera và tải nhận diện tay…");
  try {
    await provider.start(video, hands => {
      window.arMathBridge.onSpatialFrames(hands);
      drawSkeleton(hands);
    }, message => window.arMathBridge.setCameraStatus(message));
    if (generation !== cameraGeneration) return;
    preview.srcObject = video.srcObject;
    window.arMathBridge.setCameraActive(true);
  } catch (error) {
    if (generation !== cameraGeneration) return;
    provider.stop();
    const message = error instanceof Error ? error.message : String(error);
    window.arMathBridge.setCameraActive(false);
    window.arMathBridge.setCameraStatus(message);
    console.error("Spatial webcam provider failed to start.", error);
  } finally {
    if (generation === cameraGeneration) cameraStarting = false;
  }
}

function stopCamera(): void {
  cameraGeneration++;
  cameraStarting = false;
  provider.stop();
  preview.srcObject = null;
  window.arMathBridge.setCameraActive(false);
  window.arMathBridge.setCameraStatus("Camera đã tắt.");
}

window.spatialCamera = {
  start: startCamera,
  stop: stopCamera,
  toggle: async () => video.srcObject ? stopCamera() : startCamera(),
};
window.THREE = THREE;
void window.arMathBridge.initializeScene(THREE);

document.getElementById("btnCam")?.addEventListener("click", () => {
  void window.spatialCamera.toggle();
});
window.addEventListener("resize", resizeSkeleton);
resizeSkeleton();
