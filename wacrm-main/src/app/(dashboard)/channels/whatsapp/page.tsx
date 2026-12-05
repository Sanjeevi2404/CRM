"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { useDepartment } from "@/contexts/department-context";
import {
  filterChannelsByDepartment,
  findDepartmentForChannel,
} from "@/lib/inbox/conversations";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Key,
  Loader2,
  MoreVertical,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { WhatsAppWorkspaceSettings } from "@/components/channels/whatsapp-workspace-settings";
import { toast } from "sonner";

interface ChannelItem {
  id: string;
  channel_name: string;
  phone_number_id: string;
  waba_id: string;
  display_phone_number: string;
  verified_name?: string;
  quality_rating: string;
  status: "connected" | "disconnected" | "failed";
  department_id?: string | null;
  is_default: boolean;
  source: string;
  connected_at: string;
  templates_count: number;
}

export default function WhatsAppChannelsPage() {
  const { departments, activeDepartmentId } = useDepartment();
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const scopedChannels = useMemo(
    () => filterChannelsByDepartment(channels, departments, activeDepartmentId),
    [channels, departments, activeDepartmentId]
  );
  const [loading, setLoading] = useState(true);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [qrModalChannel, setQrModalChannel] = useState<ChannelItem | null>(null);
  const [tokenModalChannel, setTokenModalChannel] = useState<ChannelItem | null>(null);
  const [newChannelToken, setNewChannelToken] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const [testingChannelId, setTestingChannelId] = useState<string | null>(null);
  const [configRefreshSignal, setConfigRefreshSignal] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedWabaId, setCopiedWabaId] = useState<string | null>(null);

  // Manual configuration form state
  const [savingManual, setSavingManual] = useState(false);
  const [channelName, setChannelName] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [isDefaultNumber, setIsDefaultNumber] = useState(false);

  // Embedded signup loading state & tabs
  const [launchingEmbedded, setLaunchingEmbedded] = useState(false);
  const hasEmbeddedConfig = Boolean(
    process.env.NEXT_PUBLIC_META_APP_ID && process.env.NEXT_PUBLIC_META_CONFIG_ID
  );
  const [connectTab, setConnectTab] = useState<"manual" | "embedded">("manual");

  const fetchChannels = useCallback(async () => {
    try {
      const res = await fetch("/api/channels/whatsapp");
      if (res.ok) {
        const data = await res.json();
        setChannels(data.channels || []);
        setConfigRefreshSignal((n) => n + 1);
      } else {
        toast.error("Failed to load WhatsApp numbers");
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error loading channels");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChannels();
  }, [fetchChannels]);

  // Load Meta Facebook SDK for Embedded Signup
  useEffect(() => {
    const appId = process.env.NEXT_PUBLIC_META_APP_ID;
    if (!appId || typeof window === "undefined") return;

    if (!(window as any).FB) {
      (window as any).fbAsyncInit = function () {
        (window as any).FB.init({
          appId: appId,
          autoLogAppEvents: true,
          xfbml: true,
          version: "v21.0",
        });
      };
      const script = document.createElement("script");
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      script.defer = true;
      document.body.appendChild(script);
    }
  }, []);

  // Listen for Meta Embedded Signup postMessage event
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (
        event.origin !== "https://www.facebook.com" &&
        event.origin !== "https://web.facebook.com"
      ) {
        return;
      }
      try {
        const raw = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (raw.type === "WA_EMBEDDED_SIGNUP" && raw.event === "FINISH") {
          const { phone_number_id, waba_id } = raw.data || {};
          if (phone_number_id && wabaId) {
            toast.info("Meta session verified. Finalizing setup...");
          }
        }
      } catch {
        // Not a JSON message or not embedded signup
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Launch Meta Embedded Signup
  const handleLaunchEmbeddedSignup = () => {
    const appId = process.env.NEXT_PUBLIC_META_APP_ID;
    const configId = process.env.NEXT_PUBLIC_META_CONFIG_ID;

    if (!appId || !configId) {
      toast.info(
        "Meta Embedded Signup requires NEXT_PUBLIC_META_APP_ID & CONFIG_ID in .env.local. Switched to Direct API Setup."
      );
      setConnectTab("manual");
      return;
    }

    if (typeof window === "undefined" || !(window as any).FB) {
      toast.error("Meta SDK is initializing. Please wait 2 seconds and try again.");
      return;
    }

    setLaunchingEmbedded(true);
    (window as any).FB.login(
      async (response: any) => {
        setLaunchingEmbedded(false);
        if (response.authResponse?.code) {
          const code = response.authResponse.code;
          toast.loading("Exchanging Meta authorization code...", { id: "signup-sync" });
          try {
            const syncRes = await fetch("/api/channels/whatsapp", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                source: "embedded_signup",
                code,
              }),
            });
            const syncData = await syncRes.json();
            if (syncRes.ok) {
              toast.success("WhatsApp number connected successfully!", { id: "signup-sync" });
              setConnectModalOpen(false);
              fetchChannels();
            } else {
              toast.error(syncData.error || "Failed to complete onboarding", { id: "signup-sync" });
            }
          } catch (err: any) {
            toast.error(err.message || "Network error", { id: "signup-sync" });
          }
        } else {
          toast.error("Meta signup was cancelled or closed.");
        }
      },
      {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          feature: "whatsapp_embedded_signup",
          sessionInfoVersion: "3",
        },
      }
    );
  };

  // Submit manual configuration
  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumberId.trim() || !wabaId.trim() || !accessToken.trim()) {
      toast.error("Please fill in Phone Number ID, WABA ID, and Permanent Access Token.");
      return;
    }

    if (phoneNumberId.includes("@") || !/^\d+$/.test(phoneNumberId.trim())) {
      toast.error("Phone Number ID must be the 15-16 digit numeric ID from Meta Developer Dashboard (WhatsApp > API Setup), not an email address.");
      return;
    }

    if (!/^\d+$/.test(wabaId.trim())) {
      toast.error("WABA ID must be the numeric ID from Meta Developer Dashboard.");
      return;
    }

    if (!accessToken.trim().startsWith("EAA")) {
      toast.error("Permanent Access Token must be a valid Meta Graph API token starting with 'EAA...'.");
      return;
    }

    setSavingManual(true);
    try {
      const res = await fetch("/api/channels/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "manual",
          channel_name: channelName.trim() || undefined,
          phone_number_id: phoneNumberId.trim(),
          waba_id: wabaId.trim(),
          access_token: accessToken.trim(),
          is_default: isDefaultNumber,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to connect WhatsApp number");
      }

      toast.success("WhatsApp Business number connected successfully!");
      setChannelName("");
      setPhoneNumberId("");
      setWabaId("");
      setAccessToken("");
      setIsDefaultNumber(false);
      setConnectModalOpen(false);
      fetchChannels();
    } catch (err: any) {
      toast.error(err.message || "Failed to save configuration");
    } finally {
      setSavingManual(false);
    }
  };

  // Set number as default
  const handleSetDefault = async (channelId: string) => {
    try {
      const res = await fetch(`/api/channels/whatsapp/${channelId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_default: true }),
      });
      if (res.ok) {
        toast.success("Default WhatsApp number updated");
        fetchChannels();
      } else {
        toast.error("Failed to update default number");
      }
    } catch {
      toast.error("Network error");
    }
  };

  // Disconnect / Delete channel
  const handleDeleteChannel = async (channelId: string, phone: string) => {
    if (!window.confirm(`Are you sure you want to disconnect ${phone}?`)) return;

    try {
      const res = await fetch(`/api/channels/whatsapp/${channelId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("WhatsApp number disconnected");
        fetchChannels();
      } else {
        toast.error("Failed to disconnect number");
      }
    } catch {
      toast.error("Network error");
    }
  };

  // Copy helper
  const handleCopy = (text: string, type: "link" | "waba") => {
    navigator.clipboard.writeText(text);
    if (type === "link") {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      toast.success("Link copied to clipboard!");
    } else {
      setCopiedWabaId(text);
      setTimeout(() => setCopiedWabaId(null), 2000);
      toast.success("WABA ID copied!");
    }
  };

  // Test Meta API connection for a single channel
  const handleTestChannel = async (ch: ChannelItem) => {
    setTestingChannelId(ch.id);
    const toastId = `test-channel-${ch.id}`;
    toast.loading(`Testing ${ch.display_phone_number}...`, { id: toastId });
    try {
      const res = await fetch(`/api/channels/whatsapp/${ch.id}/test`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok && data.connected) {
        const subNote =
          data.waba_subscribed === false
            ? " (Warning: WABA not subscribed to app webhooks)"
            : "";
        toast.success(
          `Connected: ${data.verified_name || ch.display_phone_number}${subNote}`,
          { id: toastId }
        );
      } else {
        toast.error(data.error || "Connection test failed", {
          id: toastId,
          duration: 8000,
        });
      }
      fetchChannels();
    } catch {
      toast.error("Network error testing connection", { id: toastId });
    } finally {
      setTestingChannelId(null);
    }
  };

  // Update Access Token for an existing channel
  const handleSaveChannelToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenModalChannel) return;
    const trimmed = newChannelToken.trim();
    if (!trimmed) {
      toast.error("Please enter a valid Meta Permanent Access Token.");
      return;
    }
    setSavingToken(true);
    try {
      const res = await fetch(`/api/channels/whatsapp/${tokenModalChannel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_token: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to verify and update access token");
      }
      toast.success("Access token verified and updated");
      setNewChannelToken("");
      setTokenModalChannel(null);
      fetchChannels();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update access token");
    } finally {
      setSavingToken(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 sm:p-6 lg:p-8">
      {/* Back button & Header */}
      <div>
        <Link
          href="/channels"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Channels Hub
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Phone className="h-6 w-6 text-emerald-400" />
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                WhatsApp Business Numbers
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Connect via Meta Embedded Signup for instant, secure onboarding or configure manually.
            </p>
          </div>
          <Button
            onClick={() => setConnectModalOpen(true)}
            className="gap-2 bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> Connect WhatsApp
          </Button>
        </div>
      </div>

      {/* Connected Numbers Card */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm shadow-sm">
        <CardHeader className="border-b border-border/40 pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-semibold">Connected Numbers</CardTitle>
              <CardDescription className="text-xs">
                Active WhatsApp Business accounts ({scopedChannels.length}{" "}
                {scopedChannels.length === 1 ? "Number" : "Numbers"})
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchChannels}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : scopedChannels.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center sm:p-12">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Phone className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-semibold">No WhatsApp Numbers Connected</h3>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground sm:text-sm">
                Connect your first WhatsApp Business number to start sending messages, automations,
                and campaigns.
              </p>
              <Button
                onClick={() => setConnectModalOpen(true)}
                className="mt-6 gap-2 bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Plus className="h-4 w-4" /> Connect Your First Number
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {scopedChannels.map((ch) => {
                const dept = findDepartmentForChannel(departments, ch);
                return (
                <div
                  key={ch.id}
                  className="flex flex-col gap-4 p-4 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  {/* Left: Icon & Name */}
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {ch.verified_name || ch.channel_name}
                        </span>
                        {ch.is_default && (
                          <Badge
                            variant="secondary"
                            className="h-5 gap-1 border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-400 font-medium"
                          >
                            <Star className="h-2.5 w-2.5 fill-amber-400" /> Default Number
                          </Badge>
                        )}
                        {dept && (
                          <Badge
                            variant="outline"
                            className="h-5 gap-1 border-border/80 bg-muted/60 text-[10px] text-foreground font-medium"
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: dept.color }}
                            />
                            {dept.name}
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className="h-5 border-border/80 text-[10px] text-muted-foreground"
                        >
                          {ch.source === "business_app" ? "Business app" : "Cloud API"}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-muted-foreground">
                        {ch.display_phone_number}
                      </p>
                    </div>
                  </div>

                  {/* Right: Metadata & Actions */}
                  <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap sm:shrink-0 sm:gap-5">
                    {/* Status */}
                    <div className="text-left sm:text-right">
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        Status
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          ch.status === "connected"
                            ? "mt-0.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs"
                            : "mt-0.5 border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs"
                        }
                      >
                        {ch.status.toUpperCase()}
                      </Badge>
                    </div>

                    {/* WABA ID */}
                    <div className="hidden lg:block text-left sm:text-right">
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        WABA ID
                      </span>
                      <button
                        onClick={() => handleCopy(ch.waba_id, "waba")}
                        className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
                        title="Click to copy WABA ID"
                      >
                        {ch.waba_id.slice(0, 10)}...
                        {copiedWabaId === ch.waba_id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>

                    {/* Templates Count */}
                    <div className="hidden sm:block text-left sm:text-right">
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                        Templates
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold text-foreground">
                        {ch.templates_count}
                      </span>
                    </div>

                    {/* Quick Link & QR Button */}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setQrModalChannel(ch)}
                      className="h-8 gap-1.5 text-xs border-border/80"
                    >
                      <QrCode className="h-3.5 w-3.5" /> Link & QR
                    </Button>

                    {/* More Menu */}
                    <DropdownMenu>
                      <DropdownMenuTrigger className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-muted text-muted-foreground transition-colors">
                        <MoreVertical className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52 whitespace-nowrap">
                        {!ch.is_default && (
                          <DropdownMenuItem
                            onClick={() => handleSetDefault(ch.id)}
                            className="gap-2 cursor-pointer"
                          >
                            <Star className="h-4 w-4 text-amber-400" /> Make Default
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => handleTestChannel(ch)}
                          disabled={testingChannelId === ch.id}
                          className="gap-2 cursor-pointer"
                        >
                          <Zap className="h-4 w-4 text-amber-400" />
                          {testingChannelId === ch.id ? "Testing..." : "Test Connection"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            setTokenModalChannel(ch);
                            setNewChannelToken("");
                          }}
                          className="gap-2 cursor-pointer"
                        >
                          <Key className="h-4 w-4 text-emerald-400" /> Update Access Token
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => { window.location.href = '/inbox' }}
                          className="gap-2 cursor-pointer"
                        >
                          View Inbox
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => handleDeleteChannel(ch.id, ch.display_phone_number)}
                          className="gap-2 text-rose-500 focus:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" /> Disconnect Number
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Workspace Webhook, Media & Setup Guide (unified from Settings) */}
      <WhatsAppWorkspaceSettings refreshSignal={configRefreshSignal} />

      {/* Connect WhatsApp Modal */}
      <Dialog open={connectModalOpen} onOpenChange={setConnectModalOpen}>
        <DialogContent className="max-w-md sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2 text-emerald-400">
              <Phone className="h-5 w-5" />
              <DialogTitle>Connect WhatsApp Business</DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              Choose how you want to connect your WhatsApp Business number.
            </DialogDescription>
          </DialogHeader>

          {/* Tab Selector */}
          <div className="flex rounded-lg bg-muted/60 p-1 text-xs mt-1">
            <button
              type="button"
              onClick={() => setConnectTab("manual")}
              className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-all flex items-center justify-center gap-1.5 ${
                connectTab === "manual"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Key className="h-3.5 w-3.5" /> Direct Credentials (Instant)
            </button>
            <button
              type="button"
              onClick={() => setConnectTab("embedded")}
              className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-all flex items-center justify-center gap-1.5 ${
                connectTab === "embedded"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> Meta Embedded Signup
            </button>
          </div>

          <div className="py-2">
            {connectTab === "manual" ? (
              <form onSubmit={handleSaveManual} className="space-y-3.5" autoComplete="off">
                {/* Hidden dummy fields to prevent aggressive browser password autofill */}
                <input type="text" name="prevent_autofill_email" style={{ display: "none" }} tabIndex={-1} autoComplete="off" />
                <input type="password" name="prevent_autofill_pwd" style={{ display: "none" }} tabIndex={-1} autoComplete="new-password" />

                <div>
                  <Label htmlFor="modalChannelName" className="text-xs">
                    Channel Label (optional)
                  </Label>
                  <Input
                    id="modalChannelName"
                    name="meta_channel_label"
                    autoComplete="off"
                    data-lpignore="true"
                    placeholder="e.g. Primary Support Line, Sales Branch"
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    className="mt-1 h-9 text-xs"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="modalPhoneNumberId" className="text-xs">
                      Phone Number ID <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="modalPhoneNumberId"
                      name="meta_phone_number_id"
                      autoComplete="off"
                      data-lpignore="true"
                      placeholder="Enter Phone Number ID"
                      value={phoneNumberId}
                      onChange={(e) => setPhoneNumberId(e.target.value)}
                      required
                      className="mt-1 h-9 font-mono text-xs"
                    />
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      15–16 digit numeric ID from Meta (WhatsApp &gt; API Setup). Not an email.
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="modalWabaId" className="text-xs">
                      WABA ID <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="modalWabaId"
                      name="meta_waba_id"
                      autoComplete="off"
                      data-lpignore="true"
                      placeholder="Enter WABA ID"
                      value={wabaId}
                      onChange={(e) => setWabaId(e.target.value)}
                      required
                      className="mt-1 h-9 font-mono text-xs"
                    />
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      WhatsApp Business Account ID from Meta Dashboard.
                    </p>
                  </div>
                </div>

                <div>
                  <Label htmlFor="modalAccessToken" className="text-xs">
                    Permanent System User Access Token <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="modalAccessToken"
                    name="meta_system_user_token"
                    type="password"
                    autoComplete="new-password"
                    data-lpignore="true"
                    placeholder="EAAG..."
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    required
                    className="mt-1 h-9 font-mono text-xs"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    AES-256-GCM encrypted at rest.
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="modalIsDefault"
                    checked={isDefaultNumber}
                    onChange={(e) => setIsDefaultNumber(e.target.checked)}
                    className="h-4 w-4 rounded border-border"
                  />
                  <Label htmlFor="modalIsDefault" className="text-xs cursor-pointer">
                    Set this as the default sending number for broadcasts and inbox
                  </Label>
                </div>

                <DialogFooter className="pt-3 gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConnectModalOpen(false)}
                    className="h-9 text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={savingManual}
                    className="h-9 gap-2 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                  >
                    {savingManual ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {savingManual ? "Connecting & Validating..." : "Connect Number"}
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">
                      Meta Embedded Signup
                    </span>
                    <Badge
                      variant="secondary"
                      className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-400"
                    >
                      1-Click Popup
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                    Connect instantly with an official Meta popup window. Automatically creates or links a
                    WhatsApp Business Account and verifies phone numbers without copying API tokens.
                  </p>

                  {hasEmbeddedConfig ? (
                    <Button
                      onClick={handleLaunchEmbeddedSignup}
                      disabled={launchingEmbedded}
                      className="mt-4 w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-9"
                    >
                      {launchingEmbedded ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {launchingEmbedded ? "Connecting to Meta..." : "Continue with Facebook Login"}
                    </Button>
                  ) : (
                    <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
                      <div className="flex items-start gap-2.5">
                        <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                        <div className="space-y-2">
                          <p className="font-semibold text-amber-300">
                            Meta App ID and Config ID Required
                          </p>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            To enable the Facebook login popup, add your Meta Developer App credentials to{" "}
                            <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-foreground">
                              .env.local
                            </code>
                            :
                          </p>
                          <pre className="rounded bg-black/60 p-2 font-mono text-[11px] text-amber-200 overflow-x-auto select-all">
NEXT_PUBLIC_META_APP_ID=your_meta_app_id
NEXT_PUBLIC_META_CONFIG_ID=your_meta_config_id
                          </pre>
                          <div className="pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setConnectTab("manual")}
                              className="h-7 text-xs border-amber-500/30 text-amber-300 hover:bg-amber-500/10"
                            >
                              &larr; Use Direct Credentials (Instant)
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Link & QR Code Modal */}
      {qrModalChannel && (
        <Dialog open={!!qrModalChannel} onOpenChange={() => setQrModalChannel(null)}>
          <DialogContent className="max-w-sm text-center">
            <DialogHeader>
              <DialogTitle className="text-base">WhatsApp QR Code & Link</DialogTitle>
              <DialogDescription className="text-xs">
                {qrModalChannel.verified_name || qrModalChannel.channel_name} (
                {qrModalChannel.display_phone_number})
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col items-center justify-center py-4">
              {/* QR Image via QuickChart QR service */}
              <div className="p-3 bg-white rounded-xl shadow-inner border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://quickchart.io/qr?text=${encodeURIComponent(
                    `https://wa.me/${qrModalChannel.display_phone_number.replace(/[^0-9]/g, "")}?text=Hi`
                  )}&size=200`}
                  alt="WhatsApp QR Code"
                  className="h-48 w-48 rounded"
                />
              </div>

              <div className="mt-4 w-full space-y-2">
                <span className="text-[11px] text-muted-foreground">Direct Chat URL</span>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={`https://wa.me/${qrModalChannel.display_phone_number.replace(/[^0-9]/g, "")}?text=Hi`}
                    className="h-8 text-xs font-mono bg-muted/40"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      handleCopy(
                        `https://wa.me/${qrModalChannel.display_phone_number.replace(/[^0-9]/g, "")}?text=Hi`,
                        "link"
                      )
                    }
                    className="h-8 shrink-0 text-xs gap-1"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
            </div>

            <DialogFooter className="sm:justify-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setQrModalChannel(null)}
                className="text-xs"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Update Channel Access Token Modal */}
      {tokenModalChannel && (
        <Dialog
          open={!!tokenModalChannel}
          onOpenChange={(open) => {
            if (!open) {
              setTokenModalChannel(null);
              setNewChannelToken("");
            }
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2 text-emerald-400">
                <Key className="h-5 w-5" />
                <DialogTitle>Update Access Token</DialogTitle>
              </div>
              <DialogDescription className="text-xs">
                Refresh the Meta Cloud API token for{" "}
                <span className="font-medium text-foreground">
                  {tokenModalChannel.verified_name || tokenModalChannel.channel_name}
                </span>{" "}
                ({tokenModalChannel.display_phone_number}).
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveChannelToken} className="space-y-4">
              <div>
                <Label htmlFor="updateChannelToken" className="text-xs">
                  New Permanent Access Token <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="updateChannelToken"
                  type="password"
                  autoComplete="new-password"
                  placeholder="EAA..."
                  value={newChannelToken}
                  onChange={(e) => setNewChannelToken(e.target.value)}
                  className="mt-1 h-9 font-mono text-xs"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  We will verify this token against Meta before saving.
                </p>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTokenModalChannel(null);
                    setNewChannelToken("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingToken || !newChannelToken.trim()}
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {savingToken ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify & Save Token
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
