# Bảng Không Gian AR — ar-toan-app

Ứng dụng dạy Toán trong **một scene 3D toàn màn hình**. Mô hình Three.js trong suốt phủ lên webcam khi được bật; khi camera tắt, scene chuyển sang nền không gian tối và vẫn điều khiển được bằng chuột hoặc cảm ứng. Video và nhận diện tay chạy trực tiếp trên thiết bị, không lưu khung hình.

## Chạy ứng dụng

Cần Node.js 20 trở lên và kết nối mạng để tải Vite, Three.js và MediaPipe:

```bash
npm install
npm run dev
```

Mở URL Vite hiển thị trên terminal. Camera chỉ được yêu cầu sau khi bấm **Cài đặt → Bật camera**; trình duyệt cần HTTPS hoặc localhost và người dùng phải cấp quyền. Có thể chạy `npm start` để dùng cổng 8000, hoặc `npm start -- 8123` để chọn cổng.

## Thao tác trong không gian

- Dock nổi: chọn bài, tăng/giảm thông số chính, đổi nền camera/không gian tối, Mirror, khung xương tay và Reset.
- Chuột/cảm ứng: kéo nền để xoay mô hình; với bài phân số, chạm miếng để tô/bỏ tô hoặc kéo miếng ra khỏi khối.
- Webcam: trỏ ngón tay vào miếng để tô; pinch để kéo miếng và thả gần tâm để hút về; nắm tay và xoay cổ tay để xoay khối; hai tay pinch rồi kéo ra/vào để đổi kích thước.
- Drawer chứa tiến trình bài học, thông số bổ sung, sĩ số và ghi nhận câu trả lời.

## Đầu vào không gian

`src/spatial/types.ts` định nghĩa `SpatialHandFrame`, 21 khớp `Vec3`, điểm/lực pinch, handedness và trạng thái cử chỉ cùng interface `ISpatialInputProvider`.

- `src/spatial/providers/WebcamMediaPipeProvider.ts`: webcam + MediaPipe HandLandmarker hai tay, làm mượt khớp bằng exponential smoothing.
- `src/spatial/providers/Depth3DProviderStub.ts`: adapter WebSocket nhận frame cùng schema, làm điểm nối cho depth camera, WebXR hoặc thiết bị theo dõi tay.
- `js/50-three.js`: tương tác không phụ thuộc nguồn dữ liệu, cursor không gian, raycast, kéo thả, snap và scale/rotate.

Giáo án và các bộ dựng hình hiện có trong `js/00-core.js` và `js/10-models-1.js` đến `js/15-models-6.js` vẫn được dùng lại; chỉ lớp trình bày và đầu vào không gian được thay thế.

## Kiểm tra

```bash
npm run typecheck
npm run verify
npm run build
```

`verify` kiểm tra độ phủ bài học và tính nhất quán các model hiện có; build còn kiểm tra TypeScript và đóng gói giao diện cho production.
