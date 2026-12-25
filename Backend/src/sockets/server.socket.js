import { Server } from "socket.io";
import cookieParser from "cookie-parser";
import { identifyUser } from "../middleware/auth.middleware.js";
import { FRONTEND_URL } from "../config/urls.js";

let io;

export const initSocket = async (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: FRONTEND_URL,
      credentials: true,
    },
  });

  // Same login check as the API: the JWT cookie sent with the handshake
  io.engine.use(cookieParser());
  io.use((socket, next) => {
    identifyUser(socket.request, null, next).catch(next);
  });

  console.log("socket io server is ready...");
  

  io.on("connection", (socket) => {
    console.log("A user connected : ", socket.id);
  });
};

export function getId() {
  if (!io) {
    throw new Error("Socket.io not initiated...");
  }
  return io;
}

export function isUserSocket(socketId, userId) {
  const socket = getId().sockets.sockets.get(socketId);
  return socket?.request.user?.id === userId;
}
