"use client";

import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { socketAuth } from "@/lib/socket-auth";
import { api } from "@/lib/api";
import { SERVER_URL } from "@/lib/config";

export const useSocket = (
  roomId: string,
  user: { id?: string; name: string; color: string },
) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [role, setRole] = useState<'owner' | 'editor' | 'viewer' | null>(null);
  const [accessError, setAccessError] = useState('');
  const { id, name, color } = user;

  useEffect(() => {
    if (!id) return;
    const connection = io(SERVER_URL, { autoConnect: false, auth: socketAuth });
    queueMicrotask(() => setSocket(connection));
    connection.on("connect", () => {
      connection.emit("room:join", { roomId, user: { id, name, color } });
    });
    connection.on("room:init", ({ role }: { role: 'owner' | 'editor' | 'viewer' }) => {
      setIsConnected(true); setRole(role); setAccessError('');
      void api(`workspaces/${roomId}/visit`, 'POST', { kind: 'board' }).catch(() => {});
    });
    connection.on("access:denied", ({ message }: { message: string }) => { setAccessError(message); setIsConnected(false); setRole(null); });
    connection.on("connect_error", () => { setAccessError('Unable to connect. Log in and check your workspace access.'); });
    connection.on("access:changed", () => { setAccessError('Access changed. Reopen the workspace to continue.'); setIsConnected(false); setRole(null); });
    connection.on("disconnect", () => setIsConnected(false));
    // Let canvas subscriptions attach before requesting the initial snapshot.
    const timer = setTimeout(() => connection.connect(), 0);
    return () => {
      clearTimeout(timer);
      connection.disconnect();
      setIsConnected(false);
    };
  }, [roomId, id, name, color]);

  return { socket, isConnected, role, accessError };
};
