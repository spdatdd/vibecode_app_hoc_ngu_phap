# Ghi chú dự án

## Trạng thái mới nhất
Đã **XÓA toàn bộ ảnh + logic ảnh trong app** (theo yêu cầu):

- **JS**: xóa `src/js/visuals.js`; xóa `renderWordVisual()` trong `src/js/views/vocab.js`;
  bỏ import/tham chiếu ở `src/js/views/lesson.js`, `src/js/state.js`, `src/js/main.js`.
- **Dữ liệu**: xóa `src/data/example-images.json`, `vocab-images.json`, `vocab-icons.json`, `vocab-svg.json`.
- **Assets**: xóa `src/assets/examples/`, `src/assets/vocab-icons/`.
- **CSS**: xóa khối `.word-visual*`, `.example-gallery`, `.example-card`, `.example-scene-*`.
- **Scripts tooling**: xóa `scripts/vocab-*.mjs`, `scripts/svg-sanitize.mjs`, `scripts/data/*`.
- **Package**: bỏ các npm script `images:vocab`, `review:vocab`, `svg:vocab`, `icons:vocab`, `review:icons`, `missing:vocab`.
- **Generated**: xóa `vocab_images/` và script Python tạo ảnh (`generate_vocab_images.py`, `build_*.py`, `vocabulary*.csv`).

Đã **rebuild `www/`** (`npm run build:web`) và **`npx cap sync android`** → cả 3 bản (`src/`, `www/`, `android/.../public/`) đều sạch ảnh.
Tests: **15/15 pass**.

## File orphan còn lại (có thể xóa thêm nếu muốn)
- `README.md`, `requirements.txt`, `.env` (chứa OPENROUTER_API_KEY), `work/` (workflow ChatGPT cũ).
- `scripts/generate-android-icons.py` (icon app Android — KHÔNG liên quan ảnh từ vựng).


## Trạng thái
- Đã tạo: `.env`, `requirements.txt`, `vocabulary.csv`, `generate_vocab_images.py`, `README.md`, `.gitignore` (bổ sung), `note.md`.
- Model mặc định: `google/gemini-2.5-flash-image` (rẻ nhất + ổn định).
- Đã test resume: thêm 5 từ mới vào `vocabulary.csv` (tổng 15) → chạy lại chỉ tạo 5 ảnh mới, **bỏ qua 10 ảnh cũ** (`Thành công: 5 | Bỏ qua: 10 | Lỗi: 0`). ✅
- Hiện có **15 ảnh** trong `vocab_images/` (~314 KB tổng): **512×512, ~13–29 KB/ảnh**, KHÔNG chữ.
- Tham số: `--size` (mặc định 512) và `--quality` (mặc định 80) để giảm độ phân giải/dung lượng.

## Lưu ý kỹ thuật (QUAN TRỌNG)
- OpenRouter **KHÔNG có** model `flux-*` → dùng `google/gemini-2.5-flash-image` (hoặc `gemini-3.1-flash-image`, `openai/gpt-5-image`).
- Endpoint: `POST /api/v1/chat/completions` với `modalities: ["image","text"]`; ảnh nằm ở `choices[0].message.images[].image_url.url` (data-url base64 PNG).
- KHÔNG truyền `image_config` (không tương thích với model Gemini image của OpenRouter).
- Script ép stdout/stderr UTF-8 để tránh lỗi cp1252 trên Windows.
- Đã cài Pillow (13.0.0) → ảnh được ép sang JPEG chuẩn (trước đó chỉ ghi nguyên bytes PNG).

## Bước tiếp theo (nếu cần)
- Thêm từ vựng vào `vocabulary.csv` rồi chạy lại; ảnh đã có sẽ tự bỏ qua (resume).
- Muốn in chữ từ + nghĩa lên ảnh: `python generate_vocab_images.py --include-text`.
