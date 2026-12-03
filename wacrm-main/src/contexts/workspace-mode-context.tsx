"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type WorkspaceMode = "business" | "creator";

interface WorkspaceModeContextValue {
  mode: WorkspaceMode;
  setMode: (mode: WorkspaceMode) => void;
  isBusiness: boolean;
  isCreator: boolean;
}

const WorkspaceModeContext = createContext<WorkspaceModeContextValue | undefined>(undefined);

const STORAGE_KEY = "wacrm_workspace_mode";

export function WorkspaceModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<WorkspaceMode>("business");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "business" || stored === "creator") {
        setModeState(stored);
      }
    } catch {
      // localStorage may fail in restricted iframe or private mode
    } finally {
      setHydrated(true);
    }
  }, []);

  const setMode = (newMode: WorkspaceMode) => {
    setModeState(newMode);
    try {
      localStorage.setItem(STORAGE_KEY, newMode);
    } catch {
      // ignore
    }
  };

  return (
    <WorkspaceModeContext.Provider
      value={{
        mode,
        setMode,
        isBusiness: mode === "business",
        isCreator: mode === "creator",
      }}
    >
      {children}
    </WorkspaceModeContext.Provider>
  );
}

export function useWorkspaceMode() {
  const context = useContext(WorkspaceModeContext);
  if (!context) {
    // Graceful fallback for components rendered outside the provider (e.g. tests)
    return {
      mode: "business" as WorkspaceMode,
      setMode: () => {},
      isBusiness: true,
      isCreator: false,
    };
  }
  return context;
}
