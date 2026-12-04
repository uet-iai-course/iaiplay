/* Cấu hình kết nối WebRTC.
 *
 * STUN (miễn phí) đủ khi cùng Wi-Fi/LAN. Để 2 người BẤT KỲ trên Internet vào được (4G, mạng trường/công ty...)
 * cần TURN – ở đây dùng Cloudflare TURN (app "uet-iai-playground").
 *
 * ⚠ File này công khai: ai mở trang cũng đọc được apiToken bên dưới và có thể dùng quota TURN của bạn.
 *   Nếu bị lạm dụng, hãy tạo lại token trong Cloudflare Dashboard → Realtime → TURN, hoặc chuyển sang
 *   dùng Worker (thư mục /worker) và điền turnEndpoint thay cho cloudflareTurn.
 */
window.IAI_CONFIG = {
  cloudflareTurn: {
    keyId: 'f53e0fae9db26550d12d226ce149fb85', // Turn Token ID
    apiToken: 'e15af0db3c192ed9739bb2beb8f4b520bbafc8f66a65c84661a074a6d7850d02',
    ttl: 21600, // credential sống 6 giờ
  },

  // Cách an toàn hơn: URL của Worker (xem worker/README.md), ví dụ 'https://iai-turn.<tai-khoan>.workers.dev/ice'
  turnEndpoint: '',

  // (Tuỳ chọn) ICE server cố định khác
  iceServers: [],
};
