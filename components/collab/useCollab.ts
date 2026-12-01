"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { CanvasElement } from "@/components/framer-editor/types";

export interface CollabPeer {
  userId: string;
  displayName: string;
  color: string;
  cursor: { x: number; y: number } | null;
  socketId?: string;
}

export interface CollabSelf {
  userId: string;
  displayName: string;
  color: string;
}

interface UseCollabOptions {
  companyId: string | null;
  enabled?: boolean;
  onRemoteDoc?: (payload: {
    revision: number;
    elements: CanvasElement[];
    from?: CollabPeer;
  }) => void;
}

function collabUrl() {
  return process.env.NEXT_PUBLIC_COLLAB_URL || "http://localhost:3001";
}

export function useCollab({ companyId, enabled = true, onRemoteDoc }: UseCollabOptions) {
  const [connected, setConnected] = useState(false);
  const [peers, setPeers] = useState<CollabPeer[]>([]);
  const [self, setSelf] = useState<CollabSelf | null>(null);
  const [revision, setRevision] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const onRemoteDocRef = useRef(onRemoteDoc);
  onRemoteDocRef.current = onRemoteDoc;

  useEffect(() => {
    if (!enabled || !companyId) return;

    let cancelled = false;
    let socket: Socket | null = null;

    (async () => {
      try {
        const tokenRes = await fetch("/api/auth/session-token", {
          credentials: "include",
        });
        if (!tokenRes.ok) return;
        const { token } = await tokenRes.json();
        if (!token || cancelled) return;

        socket = io(collabUrl(), {
          auth: { token },
          transports: ["websocket", "polling"],
          autoConnect: true,
        });
        socketRef.current = socket;

        socket.on("connect", () => {
          setConnected(true);
          socket?.emit(
            "room:join",
            { companyId },
            (ack: {
              ok?: boolean;
              presence?: CollabPeer[];
              revision?: number;
              doc?: { elements?: CanvasElement[] } | null;
              self?: CollabSelf;
            }) => {
              if (!ack?.ok) return;
              setPeers((ack.presence || []).filter((p) => p.userId !== ack.self?.userId));
              setSelf(ack.self || null);
              setRevision(ack.revision || 0);
              if (ack.doc?.elements && onRemoteDocRef.current) {
                onRemoteDocRef.current({
                  revision: ack.revision || 0,
                  elements: ack.doc.elements,
                });
              }
            }
          );
        });

        socket.on("disconnect", () => setConnected(false));

        socket.on("presence:sync", (presence: CollabPeer[]) => {
          setPeers((prev) => {
            const me = socketRef.current?.id;
            return presence.filter((p) => p.socketId !== me);
          });
        });

        socket.on(
          "cursor:move",
          (payload: CollabPeer & { cursor: { x: number; y: number } }) => {
            setPeers((prev) => {
              const others = prev.filter(
                (p) => p.socketId !== payload.socketId && p.userId !== payload.userId
              );
              return [
                ...others,
                {
                  userId: payload.userId,
                  displayName: payload.displayName,
                  color: payload.color,
                  cursor: payload.cursor,
                  socketId: payload.socketId,
                },
              ];
            });
          }
        );

        socket.on(
          "doc:update",
          (payload: {
            revision: number;
            doc: { elements: CanvasElement[] };
            from?: CollabPeer;
          }) => {
            setRevision(payload.revision);
            onRemoteDocRef.current?.({
              revision: payload.revision,
              elements: payload.doc.elements,
              from: payload.from,
            });
          }
        );
      } catch (err) {
        console.error("collab connect failed", err);
      }
    })();

    return () => {
      cancelled = true;
      socket?.disconnect();
      socketRef.current = null;
      setConnected(false);
      setPeers([]);
    };
  }, [companyId, enabled]);

  const sendCursor = useCallback((x: number, y: number) => {
    socketRef.current?.emit("cursor:move", { x, y });
  }, []);

  const broadcastDoc = useCallback(
    (elements: CanvasElement[], brandColor?: string) => {
      return new Promise<{ ok: boolean; revision?: number; conflict?: boolean }>(
        (resolve) => {
          const sock = socketRef.current;
          if (!sock?.connected) {
            resolve({ ok: false });
            return;
          }
          sock.emit(
            "doc:update",
            { elements, brandColor, baseRevision: revision },
            (ack: {
              ok?: boolean;
              revision?: number;
              conflict?: boolean;
              doc?: { elements: CanvasElement[] };
            }) => {
              if (ack?.ok && typeof ack.revision === "number") {
                setRevision(ack.revision);
              }
              if (ack?.conflict && ack.doc?.elements && onRemoteDocRef.current) {
                onRemoteDocRef.current({
                  revision: ack.revision || revision,
                  elements: ack.doc.elements,
                });
              }
              resolve({
                ok: !!ack?.ok,
                revision: ack?.revision,
                conflict: !!ack?.conflict,
              });
            }
          );
        }
      );
    },
    [revision]
  );

  return {
    connected,
    peers,
    self,
    revision,
    setRevision,
    sendCursor,
    broadcastDoc,
  };
}
