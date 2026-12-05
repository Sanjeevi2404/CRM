"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  Phone,
  Share2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useWorkspaceMode } from "@/contexts/workspace-mode-context";

export default function ChannelsHubPage() {
  const { mode } = useWorkspaceMode();
  const [loading, setLoading] = useState(true);
  const [waCount, setWaCount] = useState<number | null>(null);
  const [igCount, setIgCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [waRes, igRes] = await Promise.allSettled([
          fetch("/api/channels/whatsapp").then((r) => (r.ok ? r.json() : null)),
          fetch("/api/channels/instagram").then((r) => (r.ok ? r.json() : null)),
        ]);
        if (cancelled) return;
        setWaCount(
          waRes.status === "fulfilled" && Array.isArray(waRes.value?.channels)
            ? waRes.value.channels.length
            : 0
        );
        setIgCount(
          igRes.status === "fulfilled" && Array.isArray(igRes.value?.accounts)
            ? igRes.value.accounts.length
            : 0
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <div className="flex items-center gap-2">
          <Share2 className="h-6 w-6 text-emerald-400" />
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Channels Hub
          </h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Connect and manage your messaging channels in one place.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* WhatsApp Business Card */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm shadow-sm flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg">WhatsApp Business</CardTitle>
                  <CardDescription className="text-xs">
                    Cloud API numbers, webhooks & QR links
                  </CardDescription>
                </div>
              </div>
              {mode === "business" && (
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px]"
                >
                  Active Mode
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      (waCount ?? 0) > 0 ? "text-emerald-400" : "text-muted-foreground"
                    }`}
                  />
                  <span>
                    {waCount === 1
                      ? "1 connected number"
                      : `${waCount ?? 0} connected numbers`}
                  </span>
                </>
              )}
            </div>
            <Link href="/channels/whatsapp" className="block">
              <Button className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white">
                Manage WhatsApp <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        {/* Instagram Card */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm shadow-sm flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/10 text-pink-400 border border-pink-500/20">
                  <Camera className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg">Instagram</CardTitle>
                  <CardDescription className="text-xs">
                    Direct Messages & Comment-to-DM channels
                  </CardDescription>
                </div>
              </div>
              {mode === "creator" && (
                <Badge
                  variant="outline"
                  className="border-pink-500/30 bg-pink-500/10 text-pink-400 text-[10px]"
                >
                  Active Mode
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      (igCount ?? 0) > 0 ? "text-pink-400" : "text-muted-foreground"
                    }`}
                  />
                  <span>
                    {igCount === 1
                      ? "1 connected account"
                      : `${igCount ?? 0} connected accounts`}
                  </span>
                </>
              )}
            </div>
            <Link href="/channels/instagram" className="block">
              <Button variant="outline" className="w-full gap-2">
                Manage Instagram <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
