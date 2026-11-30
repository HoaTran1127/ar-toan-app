import type {
  ISpatialInputProvider,
  SpatialFrameHandler,
  SpatialHandFrame,
  SpatialStatusHandler,
} from "../types";

export interface Depth3DProviderOptions {
  websocketUrl: string;
}

export class Depth3DProviderStub implements ISpatialInputProvider {
  private socket: WebSocket | null = null;
  private statusHandler?: SpatialStatusHandler;

  constructor(private readonly options: Depth3DProviderOptions) {}

  async start(
    _video: HTMLVideoElement,
    onFrame: SpatialFrameHandler,
    onStatus?: SpatialStatusHandler,
  ): Promise<void> {
    if (!this.options.websocketUrl) {
      throw new Error("Cần cấu hình websocketUrl cho thiết bị depth.");
    }
    if (this.socket?.readyState === WebSocket.OPEN) return;
    this.statusHandler = onStatus;
    const socket = new WebSocket(this.options.websocketUrl);
    this.socket = socket;

    await new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => {
        this.statusHandler?.("Depth camera đã kết nối.");
        resolve();
      }, { once: true });
      socket.addEventListener("error", () => {
        const error = new Error("Không kết nối được WebSocket của depth camera.");
        this.statusHandler?.(error.message, error);
        reject(error);
      }, { once: true });
    });

    socket.addEventListener("message", (event: MessageEvent<string>) => {
      try {
        const frames = JSON.parse(event.data) as SpatialHandFrame[];
        if (!Array.isArray(frames) || frames.some((frame) =>
          !frame.handId || !Array.isArray(frame.joints) || frame.joints.length !== 21)) {
          throw new Error("Frame depth phải có handId và đúng 21 joints.");
        }
        onFrame(frames);
      } catch (error) {
        const detail = error instanceof Error ? error : new Error(String(error));
        this.statusHandler?.(`Dữ liệu depth không hợp lệ: ${detail.message}`, detail);
      }
    });
    socket.addEventListener("close", () => {
      this.statusHandler?.("Depth camera đã ngắt kết nối.");
      this.socket = null;
    });
  }

  stop(): void {
    if (this.socket && this.socket.readyState < WebSocket.CLOSING) this.socket.close();
    this.socket = null;
  }
}
