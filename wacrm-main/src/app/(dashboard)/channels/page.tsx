"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useWorkspaceMode } from "@/contexts/workspace-mode-context";

export default function ChannelsHubPage() {
  const router = useRouter();
  const { mode } = useWorkspaceMode();

  useEffect(() => {
    if (mode === "creator") {
      router.replace("/channels/instagram");
    } else {
      router.replace("/channels/whatsapp");
    }
  }, [mode, router]);

  return (
    <div className="flex h-64 items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}
