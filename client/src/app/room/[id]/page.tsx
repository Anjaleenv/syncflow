"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  PhoneOff, 
  MonitorUp, 
  MonitorOff, 
  Copy, 
  Check, 
  Layout, 
  Users
} from "lucide-react";
import io, { Socket } from "socket.io-client";
import { createUISFX } from "uisfx";

const sfx = typeof window !== "undefined" ? createUISFX() : null;
const play = (cue: any) => {
  try {
    sfx?.play(cue);
  } catch (e) {}
};

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export default function MeetingRoomPage() {
  const { id: roomId } = useParams() as { id: string };
  const router = useRouter();

  const [socket, setSocket] = useState<Socket | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isRemoteVideoOff, setIsRemoteVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [copied, setCopied] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);

  // Socket connection to your NestJS server
  useEffect(() => {
    const s = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3000");
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, []);

  // Initialize hardware media
  useEffect(() => {
    let activeStream: MediaStream;
    async function initMedia() {
      try {
        activeStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        setStream(activeStream);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = activeStream;
        }
      } catch (err) {
        console.error("Camera access failed", err);
      }
    }
    initMedia();

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // WebRTC Setup
  const createPeerConnection = (targetSocketId: string, currentStream: MediaStream) => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnectionRef.current = pc;
    iceCandidatesQueue.current = [];

    currentStream.getTracks().forEach((track) => pc.addTrack(track, currentStream));

    pc.ontrack = (event) => {
      const incoming = event.streams[0] || new MediaStream([event.track]);
      setRemoteStream(incoming);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = incoming;
        remoteVideoRef.current.play().catch(() => {});
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit("signal-ice-candidate", {
          targetSocketId,
          candidate: event.candidate,
        });
      }
    };

    return pc;
  };

  useEffect(() => {
    if (!socket || !stream) return;

    const handleJoin = () => {
      socket.emit("join-meet", { roomId, peerId: socket.id });
    };

    if (socket.connected) {
      handleJoin();
    } else {
      socket.on("connect", handleJoin);
    }

    socket.on("user-joined-meet", async ({ callerId }: { callerId: string }) => {
      try {
        const pc = createPeerConnection(callerId, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("signal-offer", { targetSocketId: callerId, offer });
      } catch (err) {
        console.warn("[WebRTC] Error creating offer on user-joined-meet:", err);
      }
    });

    socket.on("signal-offer", async ({ callerId, offer }: { callerId: string; offer: any }) => {
      try {
        const pc = createPeerConnection(callerId, stream);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        while (iceCandidatesQueue.current.length > 0) {
          const c = iceCandidatesQueue.current.shift();
          if (c) await pc.addIceCandidate(new RTCIceCandidate(c));
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("signal-answer", { targetSocketId: callerId, answer });
      } catch (err) {
        console.warn("[WebRTC] Error handling signal-offer:", err);
      }
    });

    socket.on("signal-answer", async ({ answer }: { answer: any }) => {
      const pc = peerConnectionRef.current;
      if (!pc) return;

      // Only set remote description if we are expecting an answer (state: have-local-offer)
      if (pc.signalingState !== "have-local-offer") {
        console.warn(`[WebRTC] Ignored signal-answer because signalingState is ${pc.signalingState}`);
        return;
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        while (iceCandidatesQueue.current.length > 0) {
          const c = iceCandidatesQueue.current.shift();
          if (c) await pc.addIceCandidate(new RTCIceCandidate(c));
        }
      } catch (err) {
        console.warn("[WebRTC] Error setting remote description for answer:", err);
      }
    });

    socket.on("signal-ice-candidate", async ({ candidate }: { candidate: any }) => {
      const pc = peerConnectionRef.current;
      if (!pc || !candidate) return;

      if (pc.remoteDescription && pc.remoteDescription.type) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.warn("[WebRTC] Error adding ICE candidate:", err);
        }
      } else {
        iceCandidatesQueue.current.push(candidate);
      }
    });

    socket.on("peer-video-status", ({ isVideoOff }: { isVideoOff: boolean }) => {
      setIsRemoteVideoOff(isVideoOff);
    });

    socket.on("user-left-meet", () => {
      try { play("close"); } catch (e) {}
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
      setRemoteStream(null);
      setIsRemoteVideoOff(false);
    });

    return () => {
      socket.off("connect", handleJoin);
      socket.off("user-joined-meet");
      socket.off("signal-offer");
      socket.off("signal-answer");
      socket.off("signal-ice-candidate");
      socket.off("peer-video-status");
      socket.off("user-left-meet");
    };
  }, [socket, stream, roomId]);

  const toggleAudio = () => {
    if (!stream) return;
    const track = stream.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setIsMuted(!track.enabled);
    }
  };

  const toggleVideo = () => {
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      const next = !track.enabled;
      setIsVideoOff(next);
      if (socket) {
        socket.emit("toggle-video-status", { roomId, isVideoOff: next });
      }
    }
  };

  const toggleScreenShare = async () => {
    if (!stream) return;
    if (!isScreenSharing) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];
        screenTrackRef.current = screenTrack;

        if (peerConnectionRef.current) {
          const videoSender = peerConnectionRef.current
            .getSenders()
            .find((s) => s.track && s.track.kind === "video");
          if (videoSender) {
            await videoSender.replaceTrack(screenTrack);
          }
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
        }
        setIsScreenSharing(true);
        screenTrack.onended = () => stopScreenShare();
      } catch (e) {
        console.error(e);
      }
    } else {
      stopScreenShare();
    }
  };

  const stopScreenShare = async () => {
    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
    }
    if (stream && peerConnectionRef.current) {
      const cameraTrack = stream.getVideoTracks()[0];
      const videoSender = peerConnectionRef.current
        .getSenders()
        .find((s) => s.track && s.track.kind === "video");
      if (videoSender && cameraTrack) {
        await videoSender.replaceTrack(cameraTrack);
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    }
    setIsScreenSharing(false);
  };

  const handleEndMeeting = () => {
    try { play("close"); } catch (e) {}
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (screenTrackRef.current) screenTrackRef.current.stop();
    if (peerConnectionRef.current) peerConnectionRef.current.close();
    if (socket) socket.emit("leave-meet", { roomId });
    router.push("/meetings");
  };

  const copyRoomLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="h-screen w-screen bg-neutral-950 flex flex-col justify-between overflow-hidden">
      {/* Top Bar */}
      <div className="h-16 px-6 flex items-center justify-between border-b border-white/10 bg-neutral-900/60 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <h2 className="text-sm font-semibold text-white tracking-wide">{roomId}</h2>
          <span className="text-[11px] text-neutral-400 font-mono hidden sm:inline">
            (SyncFlow Real-Time Meet)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Share Whiteboard Canvas */}
          <button
            onClick={() => window.open(`/?room=${roomId}`, "_blank")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 transition"
          >
            <Layout className="h-3.5 w-3.5 text-blue-400" />
            <span>Open Canvas Board</span>
          </button>

          {/* Copy Meeting Link */}
          <button
            onClick={copyRoomLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 transition"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied Link!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Invite</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Video Stage */}
      <div className="flex-1 p-6 flex items-center justify-center gap-6 overflow-hidden">
        {/* Remote Video Frame */}
        {remoteStream ? (
          <div className="relative flex-1 h-full max-h-[82vh] bg-neutral-900 rounded-3xl overflow-hidden border border-white/10 flex items-center justify-center shadow-2xl">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`h-full w-full object-contain ${isRemoteVideoOff ? "hidden" : "block"}`}
            />
            {isRemoteVideoOff && (
              <div className="flex flex-col items-center justify-center gap-3 text-neutral-400">
                <div className="h-20 w-20 rounded-full bg-neutral-800 flex items-center justify-center text-lg font-bold text-white">
                  Peer
                </div>
                <span className="text-sm">Camera is off</span>
              </div>
            )}
            <div className="absolute bottom-4 left-4 bg-black/60 px-3 py-1 rounded-full text-xs font-medium text-white backdrop-blur-md">
              Peer
            </div>
          </div>
        ) : (
          <div className="relative flex-1 h-full max-h-[82vh] bg-neutral-900/40 rounded-3xl overflow-hidden border border-dashed border-white/10 flex flex-col items-center justify-center gap-3 text-neutral-400">
            <div className="h-16 w-16 rounded-full bg-white/5 flex items-center justify-center">
              <Users className="h-8 w-8 text-neutral-500 animate-pulse" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-neutral-300">Waiting for others to join...</p>
              <p className="text-xs text-neutral-500 mt-1">Share the invite link to start collaborating</p>
            </div>
            <button
              onClick={copyRoomLink}
              className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 text-xs font-medium hover:bg-emerald-600/30 transition"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Meeting Link</span>
            </button>
          </div>
        )}

        {/* Local Video Frame */}
        <div
          className={`relative transition-all duration-300 rounded-3xl overflow-hidden border border-white/10 bg-neutral-900 shadow-2xl ${
            remoteStream
              ? "w-80 h-56 absolute top-20 right-8 z-20"
              : "flex-1 h-full max-h-[82vh]"
          }`}
        >
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full ${isScreenSharing ? "object-contain" : "object-cover"} ${
              isVideoOff && !isScreenSharing ? "hidden" : "block"
            }`}
          />
          {isVideoOff && !isScreenSharing && (
            <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-neutral-900 text-neutral-400">
              <div className="h-14 w-14 rounded-full bg-neutral-800 flex items-center justify-center text-sm font-semibold text-white">
                You
              </div>
              <span className="text-xs">Camera off</span>
            </div>
          )}
          <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-black/60 px-3 py-1 rounded-full text-xs font-medium text-white backdrop-blur-md">
            <span>{isScreenSharing ? "Sharing Screen" : "You"}</span>
            {isMuted && <MicOff className="h-3 w-3 text-red-400" />}
          </div>
        </div>
      </div>

      {/* Bottom Meeting Controls Dock */}
      <div className="h-20 flex items-center justify-center gap-3 bg-neutral-950/80 backdrop-blur-md border-t border-white/10 px-6">
        <button
          onClick={toggleAudio}
          className={`h-11 w-11 rounded-full flex items-center justify-center transition ${
            isMuted ? "bg-red-500 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
          }`}
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        <button
          onClick={toggleVideo}
          disabled={isScreenSharing}
          className={`h-11 w-11 rounded-full flex items-center justify-center transition ${
            isVideoOff ? "bg-red-500 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
          } ${isScreenSharing ? "opacity-30 cursor-not-allowed" : ""}`}
          title={isVideoOff ? "Turn on camera" : "Turn off camera"}
        >
          {isVideoOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
        </button>

        <button
          onClick={toggleScreenShare}
          className={`h-11 w-11 rounded-full flex items-center justify-center transition ${
            isScreenSharing
              ? "bg-blue-600 text-white"
              : "bg-neutral-800 hover:bg-neutral-700 text-white"
          }`}
          title={isScreenSharing ? "Stop sharing" : "Share screen"}
        >
          {isScreenSharing ? <MonitorOff className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
        </button>

        <div className="h-6 w-px bg-white/20 mx-2" />

        <button
          onClick={handleEndMeeting}
          className="h-11 px-6 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-2 transition active:scale-95 shadow-lg shadow-red-600/20"
        >
          <PhoneOff className="h-4 w-4" />
          <span>Leave Room</span>
        </button>
      </div>
    </div>
  );
}
