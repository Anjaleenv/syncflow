"use client";
import { socketAuth } from "@/lib/socket-auth";
import { api } from "@/lib/api";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { getIceServers, SERVER_URL } from "@/lib/config";

export interface Participant {
  id: string;
  name: string;
  isVideoOff: boolean;
  isMuted: boolean;
}
export interface ChatMessage {
  id: string;
  sender: string;
  senderId: string;
  text: string;
  timestamp: number;
}
interface Peer {
  connection: RTCPeerConnection;
  stream: MediaStream;
  video?: RTCRtpTransceiver;
  audio?: RTCRtpTransceiver;
}

export function useMeeting(roomId: string) {
  const [selfId, setSelfId] = useState<string>();
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<
    Record<string, MediaStream>
  >({});
  const [preview, setPreview] = useState<MediaStream | null>(null);
  const [joined, setJoined] = useState(false);
  const [connected, setConnected] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);
  const [isMuted, setMuted] = useState(false);
  const [isVideoOff, setVideoOff] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [peerErrors, setPeerErrors] = useState<Record<string, string>>({});
  const socketRef = useRef<Socket | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const candidates = useRef(new Map<string, RTCIceCandidateInit[]>());
  const media = useRef<MediaStream | null>(null);
  const screen = useRef<MediaStream | null>(null);
  const active = useRef(false);
  const nameRef = useRef("Guest");
  const mutedRef = useRef(false);
  const videoOffRef = useRef(false);
  const generation = useRef(0);

  function closePeers() {
    peers.current.forEach((peer) => peer.connection.close());
    peers.current.clear();
    candidates.current.clear();
    setRemoteStreams({});
    setPeerErrors({});
  }

  function status() {
    socketRef.current?.emit("toggle-video-status", {
      isVideoOff: !screen.current && videoOffRef.current,
      isMuted: mutedRef.current,
    });
  }

  useEffect(() => {
    let disposed = false;
    const s = io(SERVER_URL, { auth: socketAuth });
    socketRef.current = s;

    function createPeer(id: string, answering = false): Peer {
      const existing = peers.current.get(id);
      if (existing) return existing;
      const connection = new RTCPeerConnection({ iceServers: getIceServers() });
      const stream = new MediaStream();
      const videoTrack =
        screen.current?.getVideoTracks()[0] ||
        media.current?.getVideoTracks()[0];
      const audioTrack = media.current?.getAudioTracks()[0];
      const video = answering
        ? undefined
        : connection.addTransceiver(videoTrack || "video", {
            direction: "sendrecv",
          });
      const audio = answering
        ? undefined
        : connection.addTransceiver(audioTrack || "audio", {
            direction: "sendrecv",
          });
      const peer: Peer = { connection, stream, video, audio };
      peers.current.set(id, peer);
      connection.ontrack = (event) => {
        stream.addTrack(event.track);
        setRemoteStreams((previous) => ({ ...previous, [id]: stream }));
      };
      connection.onicecandidate = (event) => {
        if (event.candidate)
          s.emit("signal-ice-candidate", {
            targetSocketId: id,
            candidate: event.candidate.toJSON(),
          });
      };
      connection.onconnectionstatechange = () => {
        if (connection.connectionState === "failed") {
          setPeerErrors((previous) => ({
            ...previous,
            [id]: "Connection failed. Leave and rejoin to retry.",
          }));
        }
      };
      return peer;
    }

    async function flush(id: string, connection: RTCPeerConnection) {
      const queue = candidates.current.get(id) || [];
      candidates.current.delete(id);
      for (const candidate of queue)
        await connection.addIceCandidate(candidate);
    }

    function report(error: unknown) {
      if (!disposed && active.current)
        setError(
          error instanceof Error ? error.message : "Call connection failed",
        );
    }

    s.on("connect", () => {
      setConnected(true);
      setSelfId(s.id);
      if (active.current) {
        closePeers();
        s.emit("join-meet", {
          roomId,
          name: nameRef.current,
          isMuted: mutedRef.current,
          isVideoOff: !screen.current && videoOffRef.current,
        });
      }
    });
    s.on("disconnect", () => {
      generation.current++;
      setSelfId(undefined);
      setConnected(false);
      setParticipants([]);
      closePeers();
    });
    s.on("connect_error", () =>
      setError("Unable to connect to the meeting server. Retrying…"),
    );
    s.on("access:denied", ({ message }: { message: string }) => {
      setError(message); active.current = false; setJoined(false); closePeers();
    });
    s.on("access:changed", () => {
      setError("Workspace access changed. Reopen the meeting to continue."); active.current = false; setJoined(false); closePeers();
    });
    s.on("room:participants", (roster: Participant[]) => {
      if (!active.current) return;
      setParticipants(roster);
      void api(`workspaces/${roomId}/visit`, 'POST', { kind: 'meeting' }).catch(() => {});
      setError("");
      const ids = new Set(roster.map((person) => person.id));
      for (const [id, peer] of peers.current) {
        if (!ids.has(id)) {
          peer.connection.close();
          peers.current.delete(id);
          candidates.current.delete(id);
        }
      }
      setRemoteStreams((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(([id]) => ids.has(id)),
        ),
      );
    });
    // Existing participants initiate offers to the new participant. No simultaneous offers.
    s.on("user-joined-meet", ({ callerId }: { callerId: string }) => {
      if (!active.current) return;
      const epoch = generation.current;
      const pc = createPeer(callerId).connection;
      void (async () => {
        const offer = await pc.createOffer();
        if (epoch !== generation.current) return;
        await pc.setLocalDescription(offer);
        s.emit("signal-offer", {
          targetSocketId: callerId,
          offer: pc.localDescription,
        });
      })().catch(report);
    });
    s.on(
      "signal-offer",
      ({
        callerId,
        offer,
      }: {
        callerId: string;
        offer: RTCSessionDescriptionInit;
      }) => {
        if (!active.current) return;
        const epoch = generation.current;
        const peer = createPeer(callerId, true);
        const pc = peer.connection;
        void (async () => {
          await pc.setRemoteDescription(offer);
          // Use the transceivers negotiated by the offer so both sides send media.
          peer.video = pc
            .getTransceivers()
            .find((item) => item.receiver.track.kind === "video");
          peer.audio = pc
            .getTransceivers()
            .find((item) => item.receiver.track.kind === "audio");
          for (const kind of ["video", "audio"] as const) {
            const transceiver = peer[kind];
            if (!transceiver) continue;
            transceiver.direction = "sendrecv";
            const track =
              kind === "video"
                ? screen.current?.getVideoTracks()[0] ||
                  media.current?.getVideoTracks()[0]
                : media.current?.getAudioTracks()[0];
            await transceiver.sender.replaceTrack(track || null);
          }
          await flush(callerId, pc);
          const answer = await pc.createAnswer();
          if (epoch !== generation.current) return;
          await pc.setLocalDescription(answer);
          s.emit("signal-answer", {
            targetSocketId: callerId,
            answer: pc.localDescription,
          });
        })().catch(report);
      },
    );
    s.on(
      "signal-answer",
      ({
        callerId,
        answer,
      }: {
        callerId: string;
        answer: RTCSessionDescriptionInit;
      }) => {
        const pc = peers.current.get(callerId)?.connection;
        if (pc && active.current)
          void pc
            .setRemoteDescription(answer)
            .then(() => flush(callerId, pc))
            .catch(report);
      },
    );
    s.on(
      "signal-ice-candidate",
      ({
        callerId,
        candidate,
      }: {
        callerId: string;
        candidate: RTCIceCandidateInit;
      }) => {
        if (!active.current) return;
        const pc = peers.current.get(callerId)?.connection;
        if (pc?.remoteDescription)
          void pc.addIceCandidate(candidate).catch(report);
        else
          candidates.current.set(callerId, [
            ...(candidates.current.get(callerId) || []),
            candidate,
          ]);
      },
    );
    s.on("chat:history", (history: ChatMessage[]) => {
      if (active.current) setMessages(history);
    });
    s.on("chat:message", (message: ChatMessage) => {
      if (active.current)
        setMessages((previous) =>
          [...previous.filter((item) => item.id !== message.id), message].slice(
            -100,
          ),
        );
    });

    async function prepareMedia() {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!disposed)
            setError(
              "Camera unavailable. You can join with audio or enable your camera later.",
            );
        } catch {
          stream = new MediaStream();
          if (!disposed)
            setError(
              "Camera and microphone unavailable. You can still join and use chat.",
            );
        }
      }
      if (disposed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      media.current = stream;
      mutedRef.current = !stream.getAudioTracks().length;
      videoOffRef.current = !stream.getVideoTracks().length;
      setMuted(mutedRef.current);
      setVideoOff(videoOffRef.current);
      setPreview(stream);
      setMediaReady(true);
    }
    void prepareMedia();
    return () => {
      disposed = true;
      // This ref is a session counter, intentionally read at cleanup time.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++;
      active.current = false;
      s.disconnect();
      closePeers();
      media.current?.getTracks().forEach((track) => track.stop());
      screen.current?.getTracks().forEach((track) => track.stop());
      media.current = null;
      screen.current = null;
    };
  }, [roomId]);

  function join(name: string) {
    if (!mediaReady || !socketRef.current?.connected) return;
    nameRef.current = name.trim().slice(0, 80) || "Guest";
    active.current = true;
    setJoined(true);
    setError("");
    socketRef.current.emit("join-meet", {
      roomId,
      name: nameRef.current,
      isMuted: mutedRef.current,
      isVideoOff: videoOffRef.current,
    });
  }

  function leave() {
    active.current = false;
    generation.current++;
    socketRef.current?.emit("leave-meet");
    closePeers();
    screen.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    screen.current = null;
    media.current?.getTracks().forEach((track) => track.stop());
    media.current = null;
    setPreview(null);
    setParticipants([]);
    setMessages([]);
    setJoined(false);
  }

  async function toggle(kind: "audio" | "video") {
    try {
      const stream = media.current;
      if (!stream) return;
      const ref = kind === "audio" ? mutedRef : videoOffRef;
      let track = stream.getTracks().find((item) => item.kind === kind);
      if (!track || track.readyState === "ended") {
        const acquired = await navigator.mediaDevices.getUserMedia({
          [kind]: true,
        });
        if (media.current !== stream) {
          acquired.getTracks().forEach((item) => item.stop());
          return;
        }
        track = acquired.getTracks()[0];
        stream.addTrack(track);
        ref.current = true;
        if (kind !== "video" || !screen.current) {
          for (const peer of peers.current.values())
            await peer[kind]?.sender.replaceTrack(track);
        }
      }
      ref.current = !ref.current;
      track.enabled = !ref.current;
      if (kind === "audio") setMuted(ref.current);
      else {
        setVideoOff(ref.current);
        if (!screen.current) setPreview(new MediaStream(stream.getTracks()));
      }
      status();
    } catch {
      setError(
        `Unable to access your ${kind === "audio" ? "microphone" : "camera"}. Check browser permissions.`,
      );
    }
  }

  async function stopSharing() {
    screen.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    screen.current = null;
    const camera = media.current?.getVideoTracks()[0] || null;
    await Promise.all(
      [...peers.current.values()].map((peer) =>
        peer.video?.sender.replaceTrack(camera),
      ),
    );
    setPreview(
      media.current ? new MediaStream(media.current.getTracks()) : null,
    );
    setSharing(false);
    status();
  }

  async function toggleSharing() {
    try {
      if (screen.current) {
        await stopSharing();
        return;
      }
      const epoch = generation.current;
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });
      if (!active.current || epoch !== generation.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const track = stream.getVideoTracks()[0];
      screen.current = stream;
      await Promise.all(
        [...peers.current.values()].map((peer) =>
          peer.video?.sender.replaceTrack(track),
        ),
      );
      track.onended = () => {
        void stopSharing().catch(() =>
          setError("Unable to restore camera. Rejoin the meeting."),
        );
      };
      setPreview(stream);
      setSharing(true);
      status();
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotAllowedError")
        return;
      setError("Screen sharing failed. Try sharing again.");
    }
  }

  async function sendMessage(text: string): Promise<boolean> {
    if (!active.current || !socketRef.current?.connected || !text.trim())
      return false;
    try {
      const response = await socketRef.current
        .timeout(5000)
        .emitWithAck("chat:message", { text });
      return response?.ok === true;
    } catch {
      setError("Message could not be delivered. Please retry.");
      return false;
    }
  }

  return {
    participants,
    messages,
    remoteStreams,
    preview,
    joined,
    connected,
    mediaReady,
    isMuted,
    isVideoOff,
    sharing,
    error,
    peerErrors,
    selfId,
    join,
    leave,
    toggleMic: () => toggle("audio"),
    toggleCamera: () => toggle("video"),
    toggleSharing,
    sendMessage,
  };
}
