export function generateRoomCode() {
  // Capitals and digits only, without look-alikes (O/0, I/1), so codes are easy to read out and type.
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
