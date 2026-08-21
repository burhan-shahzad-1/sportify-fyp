import { io, type Socket } from "socket.io-client";
import { API_URL, getToken } from "./api";

let socket: Socket | null = null;

export function getSocket(): Socket {
  const token = getToken();
  if (!socket) {
    socket = io(API_URL, {
      autoConnect: false,
      auth: { token },
    });
  } else {
    socket.auth = { token };
  }
  if (token && !socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
