"use client";

import type { CollabPeer, CollabSelf } from "./useCollab";

interface PresenceBarProps {
  self: CollabSelf | null;
  peers: CollabPeer[];
  connected: boolean;
}

export default function PresenceBar({ self, peers, connected }: PresenceBarProps) {
  const people = [
    ...(self
      ? [{ key: self.userId, name: self.displayName, color: self.color, you: true }]
      : []),
    ...peers.map((p) => ({
      key: `${p.userId}-${p.socketId || ""}`,
      name: p.displayName,
      color: p.color,
      you: false,
    })),
  ];

  return (
    <div className="pointer-events-none absolute top-3 right-3 z-30 flex items-center gap-2">
      <span
        className={`text-[11px] px-2 py-1 rounded-md border ${
          connected
            ? "border-emerald-500/40 text-emerald-300 bg-emerald-500/10"
            : "border-zinc-600 text-zinc-400 bg-black/40"
        }`}
      >
        {connected ? "Live" : "Offline"}
      </span>
      <div className="flex -space-x-2">
        {people.slice(0, 6).map((p) => (
          <div
            key={p.key}
            title={p.you ? `${p.name} (you)` : p.name}
            className="w-7 h-7 rounded-full border-2 border-black flex items-center justify-center text-[10px] font-semibold text-white"
            style={{ backgroundColor: p.color }}
          >
            {p.name.slice(0, 1).toUpperCase()}
          </div>
        ))}
      </div>
    </div>
  );
}
