"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  MoreVertical,
  Plus,
  QrCode,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Users,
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";

interface InstagramAccountItem {
  id: string;
  instagram_business_id: string;
  page_id?: string | null;
  username: string;
  name?: string | null;
  profile_picture_url?: string | null;
  followers_count: number;
  status: "connected" | "disconnected" | "expired" | "error";
  is_default: boolean;
  connected_at: string;
}

export default function InstagramChannelsPage() {
  const [accounts, setAccounts] = useState<InstagramAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [qrModalAccount, setQrModalAccount] = useState<InstagramAccountItem | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Form state
  const [saving, setSaving] = useState(false);
  const [instagramBusinessId, setInstagramBusinessId] = useState("");
  const [pageId, setPageId] = useState("");
  const [username, setUsername] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [isDefault, setIsDefault] = useState(false);

  const fetchAccounts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/channels/instagram");
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
      } else {
        toast.error("Failed to load Instagram accounts");
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error loading Instagram accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instagramBusinessId.trim() || !accessToken.trim()) {
      toast.error("Please enter Instagram Business Account ID and Access Token.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/channels/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagram_business_id: instagramBusinessId.trim(),
          page_id: pageId.trim() || undefined,
          username: username.trim() || undefined,
          access_token: accessToken.trim(),
          is_default: isDefault,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to connect Instagram account");
      }

      toast.success("Instagram account connected successfully!");
      setInstagramBusinessId("");
      setPageId("");
      setUsername("");
      setAccessToken("");
      setIsDefault(false);
      setConnectModalOpen(false);
      fetchAccounts();
    } catch (err: any) {
      toast.error(err.message || "Failed to save configuration");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (accountId: string) => {
    try {
      const res = await fetch(`/api/channels/instagram/${accountId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_default: true }),
      });
      if (res.ok) {
        toast.success("Default Instagram account updated");
        fetchAccounts();
      } else {
        toast.error("Failed to update default account");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const handleDisconnect = async (accountId: string, uname: string) => {
    if (!confirm(`Are you sure you want to disconnect @${uname}?`)) return;
    try {
      const res = await fetch(`/api/channels/instagram/${accountId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`@${uname} disconnected`);
        fetchAccounts();
      } else {
        toast.error("Failed to disconnect account");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const copyDmLink = (uname: string) => {
    const link = `https://ig.me/m/${uname.replace(/^@/, "")}`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    toast.success("Instagram DM link copied to clipboard!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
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
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-pink-500 via-rose-500 to-amber-500 text-white shadow-xs">
                <Camera className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Instagram Professional Accounts
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Connect your Instagram Professional or Creator accounts to manage DMs, comment-to-DM triggers, and automations.
            </p>
          </div>
          <Button
            onClick={() => setConnectModalOpen(true)}
            className="gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> Connect Instagram
          </Button>
        </div>
      </div>

      {/* Connected Accounts Card */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-xs shadow-xs">
        <CardHeader className="border-b border-border/40 pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-semibold">Connected Accounts</CardTitle>
              <CardDescription className="text-xs">
                Active Instagram Professional profiles ({accounts.length}{" "}
                {accounts.length === 1 ? "Account" : "Accounts"})
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAccounts}
              disabled={loading}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center sm:p-12">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pink-500/10 text-pink-400 border border-pink-500/20">
                <Camera className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-semibold">No Instagram Accounts Connected</h3>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground sm:text-sm">
                Connect an Instagram Professional account to unlock Comment-to-DM automations, story reply triggers, and unified inbox DMs.
              </p>
              <Button
                onClick={() => setConnectModalOpen(true)}
                className="mt-6 gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white"
              >
                <Plus className="h-4 w-4" /> Connect Your First Account
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-col gap-4 p-4 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  {/* Left: Avatar & Username */}
                  <div className="flex items-start gap-4">
                    <Avatar className="h-12 w-12 border border-pink-500/30">
                      {acc.profile_picture_url ? (
                        <AvatarImage src={acc.profile_picture_url} alt={acc.username} />
                      ) : null}
                      <AvatarFallback className="bg-gradient-to-tr from-pink-500 to-purple-600 text-white font-bold">
                        {acc.username.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-base text-foreground">
                          @{acc.username}
                        </span>
                        {acc.is_default && (
                          <Badge
                            variant="secondary"
                            className="gap-1 border-pink-500/30 bg-pink-500/10 text-[10px] text-pink-400"
                          >
                            <Star className="h-2.5 w-2.5 fill-pink-400" /> Default Account
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[10px] font-mono text-muted-foreground">
                          Professional
                        </Badge>
                      </div>

                      {acc.name && (
                        <p className="mt-0.5 text-xs text-muted-foreground font-medium">
                          {acc.name}
                        </p>
                      )}

                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        ID: {acc.instagram_business_id}
                        {acc.followers_count > 0 && ` • ${acc.followers_count.toLocaleString()} followers`}
                      </p>
                    </div>
                  </div>

                  {/* Right: Status & Actions */}
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge
                      variant="outline"
                      className="border-emerald-500/30 bg-emerald-500/10 text-xs font-medium text-emerald-400"
                    >
                      ● CONNECTED
                    </Badge>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setQrModalAccount(acc)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <QrCode className="h-3.5 w-3.5" /> Link & QR
                    </Button>

                    <a
                      href={`https://instagram.com/${acc.username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-background px-3 text-xs font-medium hover:bg-accent hover:text-accent-foreground"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Profile
                    </a>

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-input text-muted-foreground hover:bg-accent hover:text-foreground"
                        aria-label="Actions"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        {!acc.is_default && (
                          <DropdownMenuItem
                            onClick={() => handleSetDefault(acc.id)}
                            className="cursor-pointer gap-2 text-xs"
                          >
                            <Star className="h-3.5 w-3.5 text-amber-400" />
                            Set as Default Account
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => copyDmLink(acc.username)}
                          className="cursor-pointer gap-2 text-xs"
                        >
                          <Share2 className="h-3.5 w-3.5 text-pink-400" />
                          Copy DM Link
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => handleDisconnect(acc.id, acc.username)}
                          className="cursor-pointer gap-2 text-xs text-rose-500 focus:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Disconnect Account
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Connect Modal */}
      <Dialog open={connectModalOpen} onOpenChange={setConnectModalOpen}>
        <DialogContent className="max-w-md sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2 text-pink-400">
              <Camera className="h-5 w-5" />
              <DialogTitle>Connect Instagram Professional Account</DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              Enter your Meta Graph API credentials for your Instagram Professional account.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveAccount} className="space-y-4 py-2">
            <div>
              <Label htmlFor="igUsername" className="text-xs">
                Instagram Username <span className="text-rose-500">*</span>
              </Label>
              <div className="relative mt-1">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-xs text-muted-foreground font-mono">
                  @
                </span>
                <Input
                  id="igUsername"
                  placeholder="e.g. do365technologies"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="pl-7 h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="igId" className="text-xs">
                  Instagram Business Account ID <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="igId"
                  placeholder="e.g. 1784140530921184"
                  value={instagramBusinessId}
                  onChange={(e) => setInstagramBusinessId(e.target.value)}
                  required
                  className="mt-1 h-9 font-mono text-xs"
                />
              </div>

              <div>
                <Label htmlFor="pageId" className="text-xs">
                  Linked Facebook Page ID (Optional)
                </Label>
                <Input
                  id="pageId"
                  placeholder="e.g. 10984511200921"
                  value={pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  className="mt-1 h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="igToken" className="text-xs">
                Page / System User Access Token <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="igToken"
                type="password"
                placeholder="EAAG..."
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                required
                className="mt-1 h-9 font-mono text-xs"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Requires <code className="text-pink-400">instagram_basic</code> and{" "}
                <code className="text-pink-400">instagram_manage_messages</code> permissions.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="igDefault"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <Label htmlFor="igDefault" className="text-xs cursor-pointer">
                Set as default sending Instagram account for automations & inbox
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
                disabled={saving}
                className="h-9 gap-2 text-xs bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {saving ? "Validating with Meta..." : "Connect Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Link & QR Code Modal */}
      {qrModalAccount && (
        <Dialog open={!!qrModalAccount} onOpenChange={() => setQrModalAccount(null)}>
          <DialogContent className="max-w-sm text-center">
            <DialogHeader>
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-pink-500/10 text-pink-400 mb-1">
                <Camera className="h-5 w-5" />
              </div>
              <DialogTitle className="text-center text-base">
                @{qrModalAccount.username} Direct DM
              </DialogTitle>
              <DialogDescription className="text-center text-xs">
                Share this direct link or QR code to let fans and buyers message you on Instagram in one tap.
              </DialogDescription>
            </DialogHeader>

            <div className="py-3 flex flex-col items-center">
              <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
                <svg className="h-44 w-44" viewBox="0 0 100 100" fill="none">
                  <rect width="100" height="100" fill="white" />
                  <rect x="10" y="10" width="24" height="24" fill="#09090b" />
                  <rect x="14" y="14" width="16" height="16" fill="white" />
                  <rect x="18" y="18" width="8" height="8" fill="#09090b" />
                  <rect x="66" y="10" width="24" height="24" fill="#09090b" />
                  <rect x="70" y="14" width="16" height="16" fill="white" />
                  <rect x="74" y="18" width="8" height="8" fill="#09090b" />
                  <rect x="10" y="66" width="24" height="24" fill="#09090b" />
                  <rect x="14" y="70" width="16" height="16" fill="white" />
                  <rect x="18" y="74" width="8" height="8" fill="#09090b" />
                  <rect x="42" y="14" width="6" height="6" fill="#09090b" />
                  <rect x="48" y="24" width="6" height="6" fill="#09090b" />
                  <rect x="42" y="42" width="16" height="16" fill="#ec4899" />
                  <rect x="66" y="44" width="8" height="8" fill="#09090b" />
                  <rect x="78" y="56" width="8" height="8" fill="#09090b" />
                  <rect x="44" y="68" width="6" height="6" fill="#09090b" />
                  <rect x="56" y="76" width="10" height="10" fill="#09090b" />
                  <rect x="72" y="72" width="14" height="14" fill="#09090b" />
                </svg>
              </div>

              <div className="mt-4 flex w-full items-center gap-2">
                <input
                  readOnly
                  value={`https://ig.me/m/${qrModalAccount.username}`}
                  className="flex-1 rounded-md border border-input bg-muted/30 px-3 py-1.5 font-mono text-xs text-muted-foreground select-all"
                />
                <Button
                  size="sm"
                  onClick={() => copyDmLink(qrModalAccount.username)}
                  className="h-8 gap-1.5 text-xs bg-pink-600 hover:bg-pink-500 text-white shrink-0"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
