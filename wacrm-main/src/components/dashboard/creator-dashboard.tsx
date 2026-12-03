"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  ExternalLink,
  Flame,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

interface CreatorDashboardData {
  accounts: any[];
  connectedCount: number;
  primaryAccount: any | null;
  metrics: {
    totalDispatched: number;
    totalHits: number;
    activeRules: number;
    totalRules: number;
    audienceEngaged: number;
  };
  velocityData: { date: string; dmsSent: number; triggerHits: number }[];
  activeRulesList: any[];
}

export function CreatorDashboard() {
  const [data, setData] = useState<CreatorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchCreatorData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/dashboard/creator");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load Creator Studio data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCreatorData();
  }, [fetchCreatorData]);

  const isConnected = (data?.connectedCount || 0) > 0;
  const primaryAccount = data?.primaryAccount;

  return (
    <div className="space-y-6">
      {/* 1. Header Command Center */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-pink-500 via-rose-500 to-amber-500 text-white shadow-sm">
              <Camera className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Creator Studio Command Center
            </h1>
            {isConnected ? (
              <Badge variant="outline" className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-xs font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                @{primaryAccount?.username || "Connected"}
              </Badge>
            ) : (
              <Link href="/channels/instagram">
                <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs hover:bg-amber-500/20 transition-colors cursor-pointer">
                  <Sparkles className="h-3 w-3" /> Connect Account
                </Badge>
              </Link>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Automated comment-to-DM triggers, AI smart replies, and audience conversion.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchCreatorData}
            disabled={loading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>

          <Link href="/inbox">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
              <MessageSquare className="h-3.5 w-3.5 text-pink-400" /> Instagram Inbox
            </Button>
          </Link>

          <Link href="/automations/instagram">
            <Button size="sm" className="h-8 gap-1.5 text-xs bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white shadow-sm">
              <Plus className="h-3.5 w-3.5" /> New DM Automation
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. 6-Grid KPI Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {/* Card 1: Automated DMs */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Automated DMs</span>
            <Send className="h-4 w-4 text-pink-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight">
            {data?.metrics.totalDispatched || 0}
          </div>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
            <CheckCircle2 className="h-3 w-3" /> 100% Dispatched
          </p>
        </Card>

        {/* Card 2: Trigger Hits */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Trigger Hits</span>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight">
            {data?.metrics.totalHits || 0}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Posts and Reels
          </p>
        </Card>

        {/* Card 3: Active Rules */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Active Rules</span>
            <Sliders className="h-4 w-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight">
            {data?.metrics.activeRules || 0} / {data?.metrics.totalRules || 0}
          </div>
          <Link
            href="/automations/instagram"
            className="mt-1 flex items-center gap-0.5 text-[11px] text-primary hover:underline"
          >
            Manage rules &rarr;
          </Link>
        </Card>

        {/* Card 4: Audience Engaged */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Audience Engaged</span>
            <Users className="h-4 w-4 text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight">
            {data?.metrics.audienceEngaged || 0}
          </div>
          <Link
            href="/contacts"
            className="mt-1 flex items-center gap-0.5 text-[11px] text-primary hover:underline"
          >
            View fans &rarr;
          </Link>
        </Card>

        {/* Card 5: AI Auto-Reply */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">AI Auto-Reply</span>
            <Bot className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-xl font-bold tracking-tight text-emerald-400">
            Ready
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Smart DM responder
          </p>
        </Card>

        {/* Card 6: Channel Status */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Channel Status</span>
            <Camera className="h-4 w-4 text-pink-400" />
          </div>
          <div className="mt-2 text-base font-bold tracking-tight truncate">
            {isConnected ? (
              <span className="text-emerald-400">Connected</span>
            ) : (
              <span className="text-amber-400">Not Connected</span>
            )}
          </div>
          <Link
            href="/channels/instagram"
            className="mt-1 flex items-center gap-0.5 text-[11px] text-primary hover:underline"
          >
            Channel settings &rarr;
          </Link>
        </Card>
      </div>

      {/* 3. Main Chart: Instagram Automation Throughput */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-xs shadow-xs">
        <CardHeader className="border-b border-border/40 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-semibold">
                  Instagram Automation Throughput
                </CardTitle>
                <Badge variant="secondary" className="text-[10px] bg-muted/80">
                  14-Day Velocity
                </Badge>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Daily comment triggers matched vs Instant Direct Messages delivered into recipient inboxes.
              </CardDescription>
            </div>

            <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-pink-500" /> DMs Sent
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-500" /> Trigger Hits
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.velocityData || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorDms" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ec4899" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#ec4899" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorHits" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="date" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} domain={[0, "auto"]} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#18181b",
                    borderColor: "#3f3f46",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="dmsSent" stroke="#ec4899" strokeWidth={2} fillOpacity={1} fill="url(#colorDms)" name="DMs Sent" />
                <Area type="monotone" dataKey="triggerHits" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorHits)" name="Trigger Hits" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* 4. Bottom Row: Active Automation Triggers & Creator Growth Tips */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: Active Automation Triggers */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs">
          <CardHeader className="border-b border-border/40 pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-pink-400" /> Active Automation Triggers
              </CardTitle>
              <CardDescription className="text-xs">
                Rules actively scanning your Instagram comments and direct messages.
              </CardDescription>
            </div>
            <Link
              href="/automations/instagram"
              className="text-xs text-primary hover:underline font-medium inline-flex items-center gap-1"
            >
              All Automations &rarr;
            </Link>
          </CardHeader>
          <CardContent className="p-4">
            {(!data?.activeRulesList || data.activeRulesList.length === 0) ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-500/10 text-pink-400 mb-2">
                  <Zap className="h-5 w-5" />
                </div>
                <p className="text-xs font-medium text-foreground">No Active Triggers Configured</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xs">
                  Create your first Comment-to-DM trigger to start automatically sending links when users comment.
                </p>
                <Link href="/automations/instagram" className="mt-3">
                  <Button size="sm" variant="outline" className="h-7 text-xs gap-1 border-pink-500/30 text-pink-400 hover:bg-pink-500/10">
                    <Plus className="h-3.5 w-3.5" /> Create Trigger
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border/40">
                {data.activeRulesList.map((rule) => (
                  <div key={rule.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-foreground">{rule.name}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                          {rule.rule_type === "comment_to_dm" ? "Comment-to-DM" : rule.rule_type}
                        </Badge>
                        {(rule.trigger_keywords || []).map((kw: string) => (
                          <Badge key={kw} variant="outline" className="text-[10px] py-0 px-1 text-pink-400 border-pink-500/30">
                            {kw}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold text-foreground">{rule.dispatched_count || 0}</span>
                      <span className="text-[10px] text-muted-foreground block">DMs sent</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Creator Growth Tips */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs">
          <CardHeader className="border-b border-border/40 pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Lightbulb className="h-4 w-4 text-amber-400" /> Creator Growth Tips
            </CardTitle>
            <CardDescription className="text-xs">
              Proven tactics to convert Instagram comments into pipeline leads.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex items-start gap-3">
              <Flame className="h-4 w-4 shrink-0 text-pink-400 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-foreground">Single-Word Triggers in Reels</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                  Tell viewers: <em>&quot;Comment <strong>LINK</strong> and I&apos;ll DM you the direct checkout!&quot;</em> Single-word triggers have a 3.4x higher response rate.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex items-start gap-3">
              <RefreshCw className="h-4 w-4 shrink-0 text-indigo-400 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-foreground">Rotate Public Comment Replies</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                  Provide 3 or more variations (e.g. &quot;Sent!&quot;, &quot;Check your DMs!&quot;). Rotating comments keeps your account organic and avoids Instagram spam flags.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border/50 bg-muted/20 p-3 flex items-start gap-3">
              <TrendingUp className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-foreground">Instant Direct Links</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                  Include a clickable URL or WhatsApp number in your private DM reply to capture leads immediately while buyer intent is hot.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
