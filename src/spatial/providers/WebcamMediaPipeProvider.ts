import type {
  HandJoints,
  Handedness,
  ISpatialInputProvider,
  SpatialFrameHandler,
  SpatialHandFrame,
  SpatialGesture,
  SpatialStatusHandler,
  Vec3,
} from "../types";

interface Landmark { x: number; y: number; z: number }
interface VisionResult {
  landmarks: Landmark[][];
  handednesses?: Array<Array<{ categoryName?: string }>>;
}
interface HandLandmarkerInstance {
  detectForVideo(video: HTMLVideoElement, timestamp: number): VisionResult;
  close(): void;
}
interface VisionModule {
  FilesetResolver: { forVisionTasks(url: string): Promise<unknown> };
  HandLandmarker: {
    createFromOptions(fileset: unknown, options: object): Promise<HandLandmarkerInstance>;
  };
}

const VERSION = "0.10.1";
const BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const loadVision = new Function("url", "return import(url)") as (url: string) => Promise<VisionModule>;

const distance = (a: Landmark, b: Landmark): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export class WebcamMediaPipeProvider implements ISpatialInputProvider {
  private landmarker: HandLandmarkerInstance | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private frameHandler: SpatialFrameHandler | null = null;
  private statusHandler: SpatialStatusHandler | undefined;
  private animationFrame = 0;
  private generation = 0;
  private filtered = new Map<string, Vec3[]>();

  async start(
    video: HTMLVideoElement,
    onFrame: SpatialFrameHandler,
    onStatus?: SpatialStatusHandler,
  ): Promise<void> {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Trình duyệt này không cung cấp quyền truy cập camera.");
    }

    const generation = ++this.generation;
    this.video = video;
    this.frameHandler = onFrame;
    this.statusHandler = onStatus;
    this.statusHandler?.("Đang xin quyền camera…");

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (generation !== this.generation) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.stream = stream;
    video.srcObject = stream;
    await video.play();

    try {
      const vision = await loadVision(`${BASE_URL}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${BASE_URL}/wasm`);
      const landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        },
        runningMode: "VIDEO",
        numHands: 2,
      });
      if (generation !== this.generation) {
        landmarker.close();
        return;
      }
      this.landmarker = landmarker;
    } catch (error) {
      this.stop();
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Không tải được mô hình nhận diện tay: ${detail}`);
    }
    this.statusHandler?.("Camera đã bật · xử lý tay trực tiếp trên thiết bị.");
    this.detect(generation);
  }

  stop(): void {
    this.generation++;
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.landmarker?.close();
    this.landmarker = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    this.video = null;
    this.frameHandler = null;
    this.filtered.clear();
  }

  private detect(generation: number): void {
    const video = this.video;
    const landmarker = this.landmarker;
    if (!video || !landmarker || generation !== this.generation) return;

    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const timestamp = performance.now();
      const result = landmarker.detectForVideo(video, timestamp);
      const rawHands = result.landmarks ?? [];
      const hands = rawHands.map((landmarks, index) => this.toHandFrame(
        landmarks,
        result.handednesses?.[index]?.[0]?.categoryName,
        index,
        timestamp,
      ));

      if (hands.length === 2 && hands.every((hand) => hand.pinchStrength > 0.35)) {
        for (const hand of hands) hand.gesture = "two_hand_scale";
      }
      this.frameHandler?.(hands);
    }
    this.animationFrame = requestAnimationFrame(() => this.detect(generation));
  }

  private toHandFrame(
    landmarks: Landmark[],
    label: string | undefined,
    index: number,
    timestamp: number,
  ): SpatialHandFrame {
    if (landmarks.length !== 21) {
      throw new Error(`HandLandmarker trả về ${landmarks.length} điểm khớp, cần đúng 21.`);
    }
    const handId = `${label ?? "hand"}-${index}`;
    const filtered = landmarks.map((point, joint) => this.smooth(handId, joint, {
      x: point.x * 2 - 1,
      y: 1 - point.y * 2,
      z: point.z * 2,
    }));
    const joints: HandJoints = [
      filtered[0], filtered[1], filtered[2], filtered[3], filtered[4], filtered[5], filtered[6],
      filtered[7], filtered[8], filtered[9], filtered[10], filtered[11], filtered[12], filtered[13],
      filtered[14], filtered[15], filtered[16], filtered[17], filtered[18], filtered[19], filtered[20],
    ];
    const pinchPoint: Vec3 = {
      x: (joints[4].x + joints[8].x) / 2,
      y: (joints[4].y + joints[8].y) / 2,
      z: (joints[4].z + joints[8].z) / 2,
    };
    const pinchDistance = distance(landmarks[4], landmarks[8]);
    const pinchStrength = clamp(1 - pinchDistance / 0.16, 0, 1);
    const gesture: SpatialGesture = pinchDistance < 0.055
      ? "pinch"
      : this.isPointing(landmarks)
        ? "point"
        : this.isGrabbing(landmarks)
          ? "grab"
          : "idle";

    const handedness: Handedness =
      label === "Left" || label === "Right" ? label : "Unknown";
    return { handId, handedness, joints, pinchPoint, pinchStrength, gesture, timestamp };
  }

  private smooth(handId: string, joint: number, point: Vec3): Vec3 {
    const history = this.filtered.get(handId) ?? [];
    const previous = history[joint];
    const alpha = previous ? 0.42 : 1;
    const result = previous
      ? {
          x: previous.x + (point.x - previous.x) * alpha,
          y: previous.y + (point.y - previous.y) * alpha,
          z: previous.z + (point.z - previous.z) * alpha,
        }
      : point;
    history[joint] = result;
    this.filtered.set(handId, history);
    return result;
  }

  private isPointing(landmarks: Landmark[]): boolean {
    const indexExtended = landmarks[8].y < landmarks[6].y;
    const otherTips = [12, 16, 20].every((tip) => landmarks[tip].y > landmarks[tip - 2].y);
    return indexExtended && otherTips;
  }

  private isGrabbing(landmarks: Landmark[]): boolean {
    return [8, 12, 16, 20].every((tip) => distance(landmarks[tip], landmarks[0]) <
      distance(landmarks[tip - 2], landmarks[0]));
  }
}
