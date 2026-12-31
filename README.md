# Phòng phối đồ

Ứng dụng web tiếng Việt giúp phối đồ trực tiếp trên ma-nơ-canh 3D nam/nữ trước khi mua: tải ảnh quần áo thật, AI tự tách nền ngay trên trình duyệt, uốn đồ theo dáng người, xếp lớp áo khoác, tính tổng tiền và lưu set.

- Thuần HTML và JavaScript, không cần bước build, không cần máy chủ.
- Dữ liệu tủ đồ và các set đã lưu nằm hoàn toàn cục bộ trong **IndexedDB** của trình duyệt trên thiết bị của bạn.

## Chạy cục bộ

Không mở thẳng file `index.html` (vì AI chạy qua WebAssembly/Worker cần giao thức HTTP). Chạy một máy chủ tĩnh tại thư mục gốc, ví dụ:

```bash
npx serve .
```

hoặc bằng Python:

```bash
python -m http.server 3000
```

sau đó mở `http://localhost:3000`.

## Giấy phép

Mã nguồn ứng dụng phát hành theo giấy phép **GNU Affero General Public License v3.0 (AGPL-3.0)** — xem toàn văn trong file [LICENSE](./LICENSE).

Các thành phần và tài nguyên bên thứ ba đi kèm:

- **ONNX Runtime Web (`ai/ort*`)**: giấy phép **MIT**.
- **`ai/cloth-*.bin`**: mô hình `u2net_cloth_seg` phát hành cùng dự án `rembg`, đã nén 8 bit. Cần đọc giấy phép gốc trước khi dùng cho mục đích thương mại.
- **`ai/isnet-*.bin`**: từ `@imgly/background-removal-data`, giấy phép **AGPL-3.0** (vì vậy mã nguồn được công khai theo AGPL-3.0 khi đưa lên mạng).
- **`assets/ao-thun-that.webp`**: từ FASHN VTON v1.5, giấy phép **Apache-2.0**.
