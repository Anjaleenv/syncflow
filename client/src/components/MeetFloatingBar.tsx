"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  MonitorUp,
  MonitorOff,
  VideoIcon,
  Maximize2,
  Minimize2
} from "lucide-react";
import { Socket } from "socket.io-client";

interface MeetProps {
  socket?: Socket | null;
  roomId?: string;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export default function MeetFloatingBar({ socket, roomId = "default-board" }: MeetProps) {
  const searchParams = useSearchParams();
  const autoJoin = searchParams?.get("autojoin") === "true";
  const roomParam = searchParams?.get("room");
  const effectiveRoomId = roomParam || roomId;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const expandedVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);

  // Queue candidates if they arrive before remote description is set
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);

  const getActiveVideoTrack = (mediaStream: MediaStream) => {
    if (screenTrackRef.current && screenTrackRef.current.readyState === "live") {
      return screenTrackRef.current;
    }
    return mediaStream.getVideoTracks()[0];
  };

  const createPeerConnection = (targetSocketId: string, currentStream: MediaStream) => {
    // If a connection already exists, close it cleanly first
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnectionRef.current = pc;
    iceCandidatesQueue.current = [];

    // Add audio & video tracks
    currentStream.getTracks().forEach((track) => {
      pc.addTrack(track, currentStream);
    });

    // If sharing screen, ensure the screen track is sent instead of webcam
    const activeVideoTrack = getActiveVideoTrack(currentStream);
    if (activeVideoTrack && activeVideoTrack !== currentStream.getVideoTracks()[0]) {
      const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (videoSender) {
        videoSender.replaceTrack(activeVideoTrack);
      }
    }

    // Handle remote tracks
    pc.ontrack = (event) => {
      const incoming = event.streams[0] || new MediaStream([event.track]);
      setRemoteStream(incoming);

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = incoming;
        remoteVideoRef.current.play().catch(() => { });
      }
      if (expandedVideoRef.current) {
        expandedVideoRef.current.srcObject = incoming;
        expandedVideoRef.current.play().catch(() => { });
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

  const startCall = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setStream(mediaStream);
      setInCall(true);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = mediaStream;
        localVideoRef.current.play().catch(() => { });
      }

      if (socket) {
        socket.emit("join-meet", { roomId: effectiveRoomId, peerId: socket.id });
      }
    } catch (err) {
      console.error("Camera/Mic access failed:", err);
      alert("Could not access camera/mic. Check browser permissions.");
    }
  };

  // Auto-start call if user came from "Start Meet Now"
  useEffect(() => {
    if (autoJoin && !inCall && socket) {
      startCall();
    }
  }, [autoJoin, socket]);

  const toggleScreenShare = async () => {
    if (!stream || !inCall) return;

    if (!isScreenSharing) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];
        screenTrackRef.current = screenTrack;

        if (peerConnectionRef.current) {
          const senders = peerConnectionRef.current.getSenders();
          const videoSender = senders.find((s) => s.track && s.track.kind === "video");
          if (videoSender) {
            await videoSender.replaceTrack(screenTrack);
          }
        }

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
          localVideoRef.current.play().catch(() => { });
        }

        setIsScreenSharing(true);

        screenTrack.onended = () => {
          stopScreenShare();
        };
      } catch (err) {
        console.error("Screen sharing cancelled:", err);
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

    if (stream) {
      const cameraTrack = stream.getVideoTracks()[0];
      if (peerConnectionRef.current && cameraTrack) {
        const senders = peerConnectionRef.current.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === "video");
        if (videoSender) {
          await videoSender.replaceTrack(cameraTrack);
        }
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => { });
      }
    }

    setIsScreenSharing(false);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded]);

  // WebRTC Signaling Handlers with ICE Candidate Queueing
  useEffect(() => {
    if (!socket || !stream) return;

    // Caller: Creates offer when a peer joins
    socket.on("user-joined-meet", async ({ callerId }: { callerId: string }) => {
      const pc = createPeerConnection(callerId, stream);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit("signal-offer", { targetSocketId: callerId, offer });
    });

    // Callee: Receives offer and replies with answer
    socket.on("signal-offer", async ({ callerId, offer }: { callerId: string; offer: RTCSessionDescriptionInit }) => {
      try {
        const pc = createPeerConnection(callerId, stream);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));

        // Flush queued candidates
        while (iceCandidatesQueue.current.length > 0) {
          const candidate = iceCandidatesQueue.current.shift();
          if (candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("signal-answer", { targetSocketId: callerId, answer });
      } catch (err) {
        console.warn("[WebRTC] Error handling signal-offer:", err);
      }
    });

    // Caller: Receives answer and sets remote description
    socket.on("signal-answer", async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
      const pc = peerConnectionRef.current;
      if (!pc) return;

      // Only set remote description if we are expecting an answer (state: have-local-offer)
      if (pc.signalingState !== "have-local-offer") {
        console.warn(`[WebRTC] Ignored signal-answer because signalingState is ${pc.signalingState}`);
        return;
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));

        // Flush queued candidates
        while (iceCandidatesQueue.current.length > 0) {
          const candidate = iceCandidatesQueue.current.shift();
          if (candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (err) {
        console.warn("[WebRTC] Error setting remote description for answer:", err);
      }
    });

    // Both: Receive ICE candidate
    socket.on("signal-ice-candidate", async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      if (peerConnectionRef.current && peerConnectionRef.current.remoteDescription) {
        await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        // Queue until remoteDescription is set
        iceCandidatesQueue.current.push(candidate);
      }
    });

    socket.on("user-left-meet", () => {
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
      setRemoteStream(null);
      setIsExpanded(false);
    });

    return () => {
      socket.off("user-joined-meet");
      socket.off("signal-offer");
      socket.off("signal-answer");
      socket.off("signal-ice-candidate");
      socket.off("user-left-meet");
    };
  }, [socket, stream]);

  // Ensure local video always plays
  useEffect(() => {
    if (inCall && stream && localVideoRef.current && !isScreenSharing) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => { });
    }
  }, [inCall, stream, isScreenSharing]);

  // Ensure remote video always plays and unmuted
  useEffect(() => {
    if (remoteStream) {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play().catch((err) => console.log("Play failed:", err));
      }
      if (expandedVideoRef.current) {
        expandedVideoRef.current.srcObject = remoteStream;
        expandedVideoRef.current.play().catch(() => { });
      }
    }
  }, [remoteStream, isExpanded]);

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
      setIsVideoOff(!track.enabled);
    }
  };

  const endCall = () => {
    stopScreenShare();
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (socket) {
      socket.emit("leave-meet", { roomId: effectiveRoomId });
    }
    setStream(null);
    setRemoteStream(null);
    setInCall(false);
    setIsMuted(false);
    setIsVideoOff(false);
    setIsScreenSharing(false);
    setIsExpanded(false);
  };

  return (
    <>
      {/* 1. EXPANDED THEATER VIEW */}
      {inCall && remoteStream && isExpanded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-6">
          <div className="relative flex flex-col h-full w-full max-w-6xl max-h-[90vh] bg-neutral-950 rounded-2xl border border-white/10 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-neutral-900 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-medium text-white">Peer Stream</span>
                <span className="text-[11px] text-neutral-400 font-mono">(Press Esc to exit)</span>
              </div>
              <button
                onClick={() => setIsExpanded(false)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Minimize</span>
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center p-2 bg-black">
              {/* NOTE: Not muted so you can hear incoming audio */}
              <video
                ref={expandedVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. DOCK & TILES */}
      <div className="fixed bottom-5 right-6 z-40 flex flex-col items-end gap-3 pointer-events-auto">
        {inCall && (
          <div className="flex gap-3 items-end">
            {/* Remote Peer Stream */}
            {remoteStream && !isExpanded && (
              <div className="group relative h-40 w-56 overflow-hidden rounded-2xl border border-neutral-200/90 bg-neutral-900 shadow-xl ring-1 ring-black/5">
                {/* NOTE: Remote video is NOT muted so incoming audio actually plays! */}
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="h-full w-full object-cover"
                />

                <button
                  onClick={() => setIsExpanded(true)}
                  className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-medium text-white opacity-0 group-hover:opacity-100 backdrop-blur-md transition hover:bg-black/80"
                  title="Expand"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Expand</span>
                </button>

                <div className="absolute bottom-2.5 left-2.5 rounded-full bg-black/60 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-medium text-white">
                  Peer
                </div>
              </div>
            )}

            {/* Local Stream (Muted so you do NOT hear your own echo) */}
            <div className="relative h-40 w-56 overflow-hidden rounded-2xl border border-neutral-200/90 bg-neutral-900 shadow-xl ring-1 ring-black/5">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover transition-opacity duration-300 ${isVideoOff && !isScreenSharing ? "opacity-0" : "opacity-100"
                  }`}
              />
              {isVideoOff && !isScreenSharing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-950 text-neutral-400">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-800 text-xs font-semibold text-white">
                    You
                  </div>
                  <span className="mt-2 text-[11px] text-neutral-500">Camera off</span>
                </div>
              )}
              <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-medium text-white">
                <span>{isScreenSharing ? "Sharing Screen" : "You"}</span>
                {isMuted && <MicOff className="h-2.5 w-2.5 text-red-400" />}
              </div>
            </div>
          </div>
        )}

        {/* Meeting Controls */}
        <div className="flex items-center gap-1.5 rounded-full border border-neutral-200/80 bg-white/90 p-1.5 shadow-[0_4px_16px_-2px_rgba(0,0,0,0.06)] backdrop-blur-md">
          {!inCall ? (
            <button
              onClick={startCall}
              className="flex items-center gap-2 rounded-full bg-neutral-900 hover:bg-neutral-800 active:scale-95 px-4 py-2 text-xs font-medium text-white shadow-xs transition"
            >
              <VideoIcon className="h-3.5 w-3.5 text-emerald-400" />
              <span>Join Call</span>
            </button>
          ) : (
            <>
              {/* Mic Toggle */}
              <button
                onClick={toggleAudio}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${isMuted ? "bg-red-50 text-red-600 border border-red-200" : "text-neutral-700 hover:bg-neutral-100"
                  }`}
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>

              {/* Camera Toggle */}
              <button
                onClick={toggleVideo}
                disabled={isScreenSharing}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${isVideoOff ? "bg-red-50 text-red-600 border border-red-200" : "text-neutral-700 hover:bg-neutral-100"
                  } ${isScreenSharing ? "opacity-30 cursor-not-allowed" : ""}`}
                title={isVideoOff ? "Turn On Camera" : "Turn Off Camera"}
              >
                {isVideoOff ? <VideoOff className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
              </button>

              {/* Screen Share Toggle */}
              <button
                onClick={toggleScreenShare}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${isScreenSharing ? "bg-blue-50 text-blue-600 border border-blue-200" : "text-neutral-700 hover:bg-neutral-100"
                  }`}
                title={isScreenSharing ? "Stop Sharing" : "Share Screen"}
              >
                {isScreenSharing ? <MonitorOff className="h-3.5 w-3.5" /> : <MonitorUp className="h-3.5 w-3.5" />}
              </button>

              <div className="h-4 w-px bg-neutral-200 mx-0.5" />

              {/* Leave Call */}
              <button
                onClick={endCall}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 hover:bg-red-700 active:scale-95 text-white transition shadow-xs"
                title="Leave Call"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}