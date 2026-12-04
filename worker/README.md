# Máy chủ cấp TURN (Cloudflare Worker)

Cloudflare TURN cần sinh *credential ngắn hạn* bằng API token bí mật, nên không thể gọi trực tiếp từ trình duyệt
(token sẽ bị lộ cho mọi người xem mã nguồn). Worker này giữ token và chỉ trả về credential tạm thời.

## Triển khai (một lần)

```bash
cd worker
npx wrangler login
npx wrangler secret put TURN_API_TOKEN     # dán API token của TURN app, KHÔNG commit/ghi vào file
npx wrangler deploy
```

Sau khi deploy sẽ có URL dạng `https://iai-turn.<tai-khoan>.workers.dev`.

## Nối vào web

Mở `js/config.js` và điền:

```js
window.IAI_CONFIG = {
  turnEndpoint: 'https://iai-turn.<tai-khoan>.workers.dev/ice',
  iceServers: [],
};
```

Upload lại `js/config.js` (và các file đã đổi) lên hosting rồi Ctrl+F5.

## Kiểm tra

- Mở `https://iai-turn.<tai-khoan>.workers.dev/ice` từ trang web của bạn (hoặc dùng curl với header `Origin`)
  phải trả về `{"iceServers":[...]}` có `username`/`credential`.
- `ALLOWED_ORIGINS` trong `wrangler.toml` phải có đúng origin của trang (ví dụ `https://courses.iaidev.com`).

## Lưu ý bảo mật

- Nếu API token từng bị dán ở nơi công khai/chat, hãy tạo lại (rotate) trong Cloudflare Dashboard → Realtime → TURN.
- Credential sống 6 giờ; Worker cache 1 giờ để giảm số lần gọi API.
