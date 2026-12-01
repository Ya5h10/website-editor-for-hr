"use client";

import type { CollabPeer } from "./useCollab";

interface RemoteCursorsProps {
  peers: CollabPeer[];
  /** Zoom percent used by the canvas frame (default 75). */
  zoom?: number;
}

export default function RemoteCursors({ peers, zoom = 75 }: RemoteCursorsProps) {
  const scale = zoom / 100;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {peers.map((peer) => {
        if (!peer.cursor) return null;
        const left = peer.cursor.x * scale;
        const top = peer.cursor.y * scale;
        return (
          <div
            key={peer.socketId || peer.userId}
            className="absolute transition-transform duration-75 ease-out"
            style={{
              transform: `translate(${left}px, ${top}px)`,
            }}
          >
            <svg
              width="18"
              height="22"
              viewBox="0 0 18 22"
              fill="none"
              style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.45))" }}
            >
              <path
                d="M1 1L16 10.5L9.2 12.2L6.8 20L1 1Z"
                fill={peer.color}
                stroke="#111"
                strokeWidth="1"
              />
            </svg>
            <span
              className="ml-3 -mt-1 inline-block px-1.5 py-0.5 rounded text-[10px] font-medium text-white whitespace-nowrap"
              style={{ backgroundColor: peer.color }}
            >
              {peer.displayName}
            </span>
          </div>
        );
      })}
    </div>
  );
}
