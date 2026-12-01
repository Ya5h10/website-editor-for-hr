"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TopToolbar from "./TopToolbar";
import LeftSidebar from "./LeftSidebar";
import RightSidebar from "./RightSidebar";
import Canvas from "./Canvas";
import CmsView from "./CmsView";
import CodeExportPanel from "./CodeExportPanel";
import {
  CanvasElement,
  EditorMode,
  ElementStyle,
  InsertKind,
  TailwindClassMap,
  canHaveChildren,
  createElement,
  createInitialElements,
} from "./types";
import { useCollab } from "@/components/collab/useCollab";

interface FramerEditorShellProps {
  projectName?: string;
  branchName?: string;
  /** When set (e.g. from Postgres page_configs), replaces the demo HAUS canvas. */
  initialElements?: CanvasElement[];
  onPreview?: () => void;
  /** Persist Orbit blocks as draft. Receives current canvas elements. */
  onSaveDraft?: (elements: CanvasElement[]) => void | Promise<void>;
  /** Publish live careers page. Receives current canvas elements. */
  onPublish?: (elements: CanvasElement[]) => void | Promise<void>;
  publishLabel?: string;
  publishDisabled?: boolean;
  saveLabel?: string;
  saveDisabled?: boolean;
  /** Enable Socket.IO presence / cursors / live doc sync for this company. */
  companyId?: string | null;
  collabEnabled?: boolean;
}

export default function FramerEditorShell({
  projectName = "Site",
  branchName = "main",
  initialElements,
  onPreview,
  onSaveDraft,
  onPublish,
  publishLabel,
  publishDisabled,
  saveLabel,
  saveDisabled,
  companyId = null,
  collabEnabled = false,
}: FramerEditorShellProps) {
  const [mode, setMode] = useState<EditorMode>("canvas");
  const [exportScope, setExportScope] = useState<"page" | "element">("page");
  const [selectedPageId, setSelectedPageId] = useState("home");
  const [elements, setElements] = useState<CanvasElement[]>(() =>
    initialElements !== undefined ? initialElements : createInitialElements()
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialElements !== undefined) {
      return initialElements[0]?.id ?? null;
    }
    return "headline";
  });
  const [past, setPast] = useState<CanvasElement[][]>([]);
  const [future, setFuture] = useState<CanvasElement[][]>([]);
  const applyingRemote = useRef(false);
  const broadcastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleRemoteDoc = useCallback(
    (payload: { revision: number; elements: CanvasElement[] }) => {
      applyingRemote.current = true;
      setElements(payload.elements);
      applyingRemote.current = false;
    },
    []
  );

  const { connected, peers, self, sendCursor, broadcastDoc } = useCollab({
    companyId,
    enabled: collabEnabled && !!companyId,
    onRemoteDoc: handleRemoteDoc,
  });

  const openCodeExport = useCallback((scope: "page" | "element" = "page") => {
    setExportScope(scope);
    setMode("code");
  }, []);

  const selected = useMemo(
    () => elements.find((e) => e.id === selectedId) || null,
    [elements, selectedId]
  );

  const queueBroadcast = useCallback(
    (next: CanvasElement[]) => {
      if (!collabEnabled || applyingRemote.current) return;
      if (broadcastTimer.current) clearTimeout(broadcastTimer.current);
      broadcastTimer.current = setTimeout(() => {
        void broadcastDoc(next);
      }, 120);
    },
    [broadcastDoc, collabEnabled]
  );

  useEffect(() => {
    return () => {
      if (broadcastTimer.current) clearTimeout(broadcastTimer.current);
    };
  }, []);

  const commit = useCallback(
    (next: CanvasElement[] | ((prev: CanvasElement[]) => CanvasElement[])) => {
      setElements((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        setPast((p) => [...p.slice(-29), prev]);
        setFuture([]);
        queueBroadcast(resolved);
        return resolved;
      });
    },
    [queueBroadcast]
  );

  const updateElement = useCallback(
    (id: string, patch: Partial<CanvasElement>) => {
      commit((prev) =>
        prev.map((el) => (el.id === id ? { ...el, ...patch } : el))
      );
    },
    [commit]
  );

  const handleInsert = useCallback(
    (kind: InsertKind, x = 120, y = 140, parentId: string | null = null) => {
      const el = createElement(kind, {
        x,
        y,
        parentId,
      });
      commit((prev) => [...prev, el]);
      setSelectedId(el.id);
      setMode("canvas");
    },
    [commit]
  );

  const handleAddChild = useCallback(
    (kind: InsertKind) => {
      if (!selectedId) return;
      const parent = elements.find((e) => e.id === selectedId);
      if (!parent || !canHaveChildren(parent)) return;
      const kids = elements.filter((e) => e.parentId === selectedId);
      const y = 16 + kids.length * 56;
      handleInsert(kind, 16, y, selectedId);
    },
    [selectedId, elements, handleInsert]
  );

  const handleDetachChild = useCallback(
    (childId: string) => {
      const child = elements.find((e) => e.id === childId);
      const parent = child?.parentId
        ? elements.find((e) => e.id === child.parentId)
        : null;
      commit((prev) =>
        prev.map((el) =>
          el.id === childId
            ? {
                ...el,
                parentId: null,
                x: (parent?.x || 0) + el.x,
                y: (parent?.y || 0) + el.y,
              }
            : el
        )
      );
    },
    [elements, commit]
  );

  const handleMove = useCallback(
    (id: string, x: number, y: number) => {
      setElements((prev) => {
        const resolved = prev.map((el) => (el.id === id ? { ...el, x, y } : el));
        queueBroadcast(resolved);
        return resolved;
      });
    },
    [queueBroadcast]
  );

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (!p.length) return p;
      const prev = p[p.length - 1];
      setElements((current) => {
        setFuture((f) => [current, ...f]);
        queueBroadcast(prev);
        return prev;
      });
      return p.slice(0, -1);
    });
  }, [queueBroadcast]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const [next, ...rest] = f;
      setElements((current) => {
        setPast((p) => [...p, current]);
        queueBroadcast(next);
        return next;
      });
      return rest;
    });
  }, [queueBroadcast]);

  return (
    <div className="framer-editor fixed inset-0 flex flex-col overflow-hidden">
      <TopToolbar
        projectName={projectName}
        branchName={branchName}
        mode={mode}
        onModeChange={(next) => {
          if (next === "code") openCodeExport("page");
          else setMode(next);
        }}
        onPreview={onPreview}
        onSaveDraft={
          onSaveDraft
            ? () => {
                void onSaveDraft(elements);
              }
            : undefined
        }
        onPublish={
          onPublish
            ? () => {
                // Real publish persists to Postgres — do not hijack into Code export.
                void onPublish(elements);
              }
            : () => openCodeExport("page")
        }
        publishLabel={publishLabel}
        publishDisabled={publishDisabled}
        saveLabel={saveLabel}
        saveDisabled={saveDisabled}
        onInsert={(kind) => handleInsert(kind)}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      {mode === "cms" ? (
        <CmsView onBackToCanvas={() => setMode("canvas")} />
      ) : mode === "code" ? (
        <CodeExportPanel
          elements={elements}
          pageName={selectedPageId === "home" ? "Home" : selectedPageId}
          selectedId={selectedId}
          initialScope={exportScope}
          onSelectElement={setSelectedId}
          onBackToCanvas={() => setMode("canvas")}
        />
      ) : (
        <div className="flex flex-1 min-h-0">
          <LeftSidebar
            selectedPageId={selectedPageId}
            onSelectPage={setSelectedPageId}
            elements={elements}
            selectedId={selectedId}
            onSelectElement={setSelectedId}
          />

          <Canvas
            elements={elements}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={handleMove}
            onInsertAt={(kind, x, y) => handleInsert(kind, x, y)}
            collabPeers={peers}
            collabSelf={self}
            collabConnected={connected}
            onCursorMove={collabEnabled ? sendCursor : undefined}
          />

          <RightSidebar
            element={selected}
            elements={elements}
            defaultTab="agent"
            onChangeStyle={(patch: Partial<ElementStyle>) => {
              if (!selectedId) return;
              commit((prev) =>
                prev.map((el) =>
                  el.id === selectedId
                    ? { ...el, style: { ...el.style, ...patch } }
                    : el
                )
              );
            }}
            onChangeProps={(patch) => {
              if (!selectedId) return;
              commit((prev) =>
                prev.map((el) =>
                  el.id === selectedId
                    ? { ...el, props: { ...el.props, ...patch } }
                    : el
                )
              );
            }}
            onChangeName={(name) => {
              if (!selectedId) return;
              updateElement(selectedId, { name });
            }}
            onChangeSize={(size) => {
              if (!selectedId) return;
              updateElement(selectedId, size);
            }}
            onChangeTailwind={(patch: TailwindClassMap) => {
              if (!selectedId) return;
              commit((prev) =>
                prev.map((el) =>
                  el.id === selectedId
                    ? {
                        ...el,
                        tailwind: {
                          ...(el.tailwind || {}),
                          ...Object.fromEntries(
                            Object.entries(patch).map(([k, v]) => [
                              k,
                              v || undefined,
                            ])
                          ),
                        },
                      }
                    : el
                )
              );
            }}
            onChangeTailwindExtra={(extra) => {
              if (!selectedId) return;
              updateElement(selectedId, { tailwindExtra: extra });
            }}
            onSelectChild={setSelectedId}
            onAddChild={handleAddChild}
            onDetachChild={handleDetachChild}
            onExportElement={() => openCodeExport("element")}
          />
        </div>
      )}
    </div>
  );
}
