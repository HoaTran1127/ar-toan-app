export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Handedness = "Left" | "Right" | "Unknown";
export type SpatialGesture = "idle" | "point" | "pinch" | "grab" | "two_hand_scale";
export type HandJoints = [
  Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3,
  Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3,
  Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3,
];

export interface SpatialHandFrame {
  handId: string;
  handedness: Handedness;
  joints: HandJoints;
  pinchPoint: Vec3;
  pinchStrength: number;
  gesture: SpatialGesture;
  timestamp: number;
}

export type SpatialFrameHandler = (hands: SpatialHandFrame[]) => void;
export type SpatialStatusHandler = (message: string, error?: Error) => void;

export interface ISpatialInputProvider {
  start(video: HTMLVideoElement, onFrame: SpatialFrameHandler, onStatus?: SpatialStatusHandler): Promise<void>;
  stop(): void;
}
