'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import type { InstagramAccount } from '@/types';

export function InstagramSettings() {
  const [accounts, setAccounts] = useState<InstagramAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Settings preferences
  const [autoCaptureAudience, setAutoCaptureAudience] = useState(true);
  const [cooldown24h, setCooldown24h] = useState(true);
  const [defaultReply, setDefaultReply] = useState('Sent you a DM! Check your requests 📩');

  // Connect modal
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [formUsername, setFormUsername] = useState('');
  const [formName, setFormName] = useState('');
  const [formBusinessId, setFormBusinessId] = useState('');
  const [formToken, setFormToken] = useState('');
  const [formFollowers, setFormFollowers] = useState('14500');

  const webhookUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/api/instagram/webhook`
    : 'https://your-domain.com/api/instagram/webhook';
  const verifyToken = 'wacrm_meta_verify_token';

  const fetchAccounts = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/instagram/accounts');
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load Instagram accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const handleConnectAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = formUsername.replace(/^@/, '').trim();
    if (!cleanUsername || !formToken.trim()) {
      toast.error('Username and Access Token are required');
      return;
    }

    setSavingAccount(true);
    try {
      const res = await fetch('/api/instagram/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          name: formName.trim() || undefined,
          instagram_business_id: formBusinessId.trim() || `ig_${Date.now()}`,
          access_token: formToken.trim(),
          followers_count: parseInt(formFollowers, 10) || 0,
          is_default: accounts.length === 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to connect account');

      toast.success(`@${cleanUsername} connected successfully!`);
      setConnectModalOpen(false);
      setFormUsername('');
      setFormName('');
      setFormToken('');
      fetchAccounts();
    } catch (err: any) {
      toast.error(err.message || 'Error connecting account');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDisconnect = async (id: string, username: string) => {
    if (!confirm(`Disconnect @${username}?`)) return;
    try {
      const res = await fetch(`/api/instagram/accounts/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast.success(`@${username} disconnected`);
        fetchAccounts();
      } else {
        toast.error('Failed to disconnect');
      }
    } catch {
      toast.error('Network error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white shadow-sm">
              <Camera className="h-4 w-4" />
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Instagram Creator Settings
            </h2>
            <Badge
              variant="outline"
              className="border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs font-semibold"
            >
              Creator Studio
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Manage your connected Instagram accounts, Meta Graph API tokens, and Comment-to-DM triggers.
          </p>
        </div>

        <Button
          onClick={() => setConnectModalOpen(true)}
          size="sm"
          className="gap-1.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-sm self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" /> Connect Instagram
        </Button>
      </div>

      {/* Connected Accounts Card */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">Connected Professional Accounts</CardTitle>
              <CardDescription className="text-xs">
                Active Instagram Professional or Creator accounts managed in this workspace
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAccounts}
              className="h-8 gap-1 text-xs"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex h-28 items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
              Loading Instagram accounts...
            </div>
          ) : accounts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-500/10 text-purple-400 mb-2">
                <Camera className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-foreground">No Instagram account connected</p>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-sm">
                Connect your Instagram Professional account to start automating comment replies and DMs.
              </p>
              <Button
                onClick={() => setConnectModalOpen(true)}
                size="sm"
                variant="outline"
                className="mt-3 text-xs"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Connect Account
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {accounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 text-white font-bold text-sm shadow-sm">
                      {acc.username.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">@{acc.username}</span>
                        {acc.is_default && (
                          <Badge variant="secondary" className="text-[10px] bg-purple-500/10 text-purple-400">
                            Default
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[10px] text-emerald-400 border-emerald-500/30">
                          Connected
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {acc.name ? `${acc.name} • ` : ''}
                        {acc.followers_count ? `${acc.followers_count.toLocaleString()} followers` : 'Professional Account'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={`https://ig.me/m/${acc.username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                        <ExternalLink className="h-3 w-3" /> ig.me Link
                      </Button>
                    </a>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDisconnect(acc.id, acc.username)}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Meta Webhook Configuration */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Meta Webhook Configuration</CardTitle>
          <CardDescription className="text-xs">
            Configure these parameters in your Meta for Developers App under &quot;Instagram &gt; Webhooks&quot;
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs font-semibold">Callback URL</Label>
            <div className="mt-1 flex items-center gap-2">
              <Input
                readOnly
                value={webhookUrl}
                className="h-9 font-mono text-xs bg-muted/40"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1 text-xs shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText(webhookUrl);
                  setCopiedUrl(true);
                  toast.success('Webhook URL copied');
                  setTimeout(() => setCopiedUrl(false), 2000);
                }}
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>

          <div>
            <Label className="text-xs font-semibold">Verify Token</Label>
            <div className="mt-1 flex items-center gap-2">
              <Input
                readOnly
                value={verifyToken}
                className="h-9 font-mono text-xs bg-muted/40"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1 text-xs shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText(verifyToken);
                  setCopiedToken(true);
                  toast.success('Verify Token copied');
                  setTimeout(() => setCopiedToken(false), 2000);
                }}
              >
                {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedToken ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </div>

          <div className="rounded-lg border border-border/50 bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-purple-400" />
              Subscribed Webhook Fields
            </div>
            <p>
              Ensure you subscribe to: <code className="text-foreground font-mono">comments</code> (for Comment-to-DM), <code className="text-foreground font-mono">messages</code> (for incoming DMs), and <code className="text-foreground font-mono">mentions</code> (for Story mentions).
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Creator Automation Preferences */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Creator Automation Preferences</CardTitle>
          <CardDescription className="text-xs">
            Tune how comment automation behaves across your Instagram posts
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">Auto-Capture Fans to Audience</Label>
              <p className="text-xs text-muted-foreground">
                Automatically add anyone who triggers a Comment-to-DM to your Instagram Audience table
              </p>
            </div>
            <Switch
              checked={autoCaptureAudience}
              onCheckedChange={setAutoCaptureAudience}
            />
          </div>

          <div className="flex items-center justify-between border-t border-border/40 pt-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">24-Hour Cooldown Protection</Label>
              <p className="text-xs text-muted-foreground">
                Prevent triggering duplicate automated DMs to the same fan within 24 hours
              </p>
            </div>
            <Switch
              checked={cooldown24h}
              onCheckedChange={setCooldown24h}
            />
          </div>

          <div className="border-t border-border/40 pt-3">
            <Label className="text-xs font-semibold">Default Public Comment Reply</Label>
            <Input
              value={defaultReply}
              onChange={(e) => setDefaultReply(e.target.value)}
              className="mt-1 h-9 text-xs"
              placeholder="e.g. Sent you a DM! Check your requests 📩"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Used when a rule does not specify custom public replies.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Connect Modal */}
      <Dialog open={connectModalOpen} onOpenChange={setConnectModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-purple-400" />
              Connect Instagram Account
            </DialogTitle>
            <DialogDescription>
              Enter your Instagram Professional handle and Meta Graph API permanent access token.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConnectAccount} className="space-y-4 py-2">
            <div>
              <Label htmlFor="connectUsername" className="text-xs font-semibold">
                Instagram Handle <span className="text-rose-500">*</span>
              </Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                  @
                </span>
                <Input
                  id="connectUsername"
                  placeholder="yourhandle"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  className="pl-7 h-9 text-xs"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="connectName" className="text-xs">
                  Display Name
                </Label>
                <Input
                  id="connectName"
                  placeholder="Creative Studio"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="connectFollowers" className="text-xs">
                  Follower Count
                </Label>
                <Input
                  id="connectFollowers"
                  type="number"
                  placeholder="14500"
                  value={formFollowers}
                  onChange={(e) => setFormFollowers(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="connectBusinessId" className="text-xs">
                Instagram Business ID (optional)
              </Label>
              <Input
                id="connectBusinessId"
                placeholder="e.g. 17841400000000000"
                value={formBusinessId}
                onChange={(e) => setFormBusinessId(e.target.value)}
                className="mt-1 h-9 text-xs font-mono"
              />
            </div>

            <div>
              <Label htmlFor="connectToken" className="text-xs font-semibold">
                Meta Graph API Access Token <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="connectToken"
                type="password"
                placeholder="EAAB..."
                value={formToken}
                onChange={(e) => setFormToken(e.target.value)}
                className="mt-1 h-9 text-xs font-mono"
                required
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConnectModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={savingAccount}
                className="bg-purple-600 hover:bg-purple-500 text-white"
              >
                {savingAccount ? 'Connecting...' : 'Connect Account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
