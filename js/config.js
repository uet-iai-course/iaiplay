/* Cấu hình tuỳ chọn cho kết nối WebRTC.
 *
 * Mặc định chỉ dùng STUN (miễn phí) – đủ khi mọi người cùng Wi-Fi/mạng LAN hoặc NAT dễ tính.
 * Nếu người chơi ở KHÁC mạng (4G, mạng trường/công ty...) mà vẫn không vào được phòng, hãy thêm máy chủ TURN:
 *
 *   window.IAI_CONFIG = {
 *     iceServers: [
 *       { urls: ['turn:your-turn-host:3478', 'turns:your-turn-host:443?transport=tcp'], username: 'USER', credential: 'PASSWORD' },
 *     ],
 *   };
 *
 * Nơi lấy TURN: tự dựng coturn, hoặc dịch vụ có gói miễn phí (Metered, Twilio, Cloudflare Calls, Xirsys...).
 */
window.IAI_CONFIG = {
  iceServers: [],
};
