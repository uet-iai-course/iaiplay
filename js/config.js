/* Cấu hình tuỳ chọn cho kết nối WebRTC.
 *
 * Mặc định chỉ dùng STUN (miễn phí) – đủ khi mọi người cùng Wi-Fi/mạng LAN hoặc NAT dễ tính.
 * Để 2 người BẤT KỲ trên Internet vào được (4G, mạng trường/công ty...), cần máy chủ TURN (Cloudflare).
 *
 * KHÔNG dán API token của Cloudflare vào file này (file này công khai, ai cũng đọc được).
 * Thay vào đó triển khai Worker trong thư mục /worker (xem worker/README.md) rồi điền URL của nó vào turnEndpoint.
 */
window.IAI_CONFIG = {
  // Ví dụ: 'https://iai-turn.<ten-tai-khoan>.workers.dev/ice'
  turnEndpoint: '',

  // (Tuỳ chọn) ICE server cố định khác, ví dụ TURN tự dựng:
  // { urls: ['turn:host:3478'], username: 'USER', credential: 'PASS' }
  iceServers: [],
};
