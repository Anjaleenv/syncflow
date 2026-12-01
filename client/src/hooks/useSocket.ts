"use client";

import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { SERVER_URL } from "@/lib/config";

export const useSocket = (
  roomId: string,
  user: { id?: string; name: string; color: string },
) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { id, name, color } = user;

  useEffect(() => {
    if (!id) return;
    const connection = io(SERVER_URL, { autoConnect: false });
    queueMicrotask(() => setSocket(connection));
    connection.on("connect", () => {
      connection.emit("room:join", { roomId, user: { id, name, color } });
    });
    connection.on("room:init", () => setIsConnected(true));
    connection.on("disconnect", () => setIsConnected(false));
    // Let canvas subscriptions attach before requesting the initial snapshot.
    const timer = setTimeout(() => connection.connect(), 0);
    return () => {
      clearTimeout(timer);
      connection.disconnect();
      setIsConnected(false);
    };
  }, [roomId, id, name, color]);

  return { socket, isConnected };
};
