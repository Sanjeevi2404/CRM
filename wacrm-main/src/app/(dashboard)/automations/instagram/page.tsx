"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  Globe,
  HelpCircle,
  Lightbulb,
  Link2,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Sliders,
  Sparkles,
  Tag,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { InstagramRule } from "@/types";

export default function InstagramAutomationsPage() {
  const [rules, setRules] = useState<InstagramRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [ruleType, setRuleType] = useState<"comment_to_dm" | "story_mention" | "story_reply" | "keyword_dm">("comment_to_dm");
  const [targetType, setTargetType] = useState<"all_posts" | "specific_post">("all_posts");
  const [postIdOrUrl, setPostIdOrUrl] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [triggerKeywords, setTriggerKeywords] = useState<string[]>(["PRICE", "LINK"]);
  const [publicReplies, setPublicReplies] = useState<string[]>([
    "Check your DMs! 📩",
    "Just sent you a private message! ✨",
  ]);
  const [newReplyInput, setNewReplyInput] = useState("");
  const [dmMessage, setDmMessage] = useState("Hey {username}! 👋 Thanks for checking out our post! Here is the link you requested:");
  const [dmButtonText, setDmButtonText] = useState("Open Link");
  const [dmButtonUrl, setDmButtonUrl] = useState("https://do365.in");

  const fetchRules = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/automations/instagram/rules");
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
      } else {
        toast.error("Failed to load Instagram rules");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  const handleAddKeyword = () => {
    const trimmed = keywordInput.trim().toUpperCase();
    if (!trimmed) return;
    if (!triggerKeywords.includes(trimmed)) {
      setTriggerKeywords([...triggerKeywords, trimmed]);
    }
    setKeywordInput("");
  };

  const handleRemoveKeyword = (kw: string) => {
    setTriggerKeywords(triggerKeywords.filter((k) => k !== kw));
  };

  const handleAddReplyVariation = () => {
    const trimmed = newReplyInput.trim();
    if (!trimmed) return;
    setPublicReplies([...publicReplies, trimmed]);
    setNewReplyInput("");
  };

  const handleRemoveReplyVariation = (idx: number) => {
    setPublicReplies(publicReplies.filter((_, i) => i !== idx));
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dmMessage.trim()) {
      toast.error("Please fill in Rule Name and DM Message.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/automations/instagram/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          rule_type: ruleType,
          target_type: targetType,
          post_id_or_url: targetType === "specific_post" ? postIdOrUrl.trim() : null,
          trigger_keywords: triggerKeywords,
          public_replies: publicReplies,
          dm_message: dmMessage.trim(),
          dm_button_text: dmButtonText.trim() || null,
          dm_button_url: dmButtonUrl.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create rule");
      }

      toast.success("Instagram automation rule activated!");
      setName("");
      setDmMessage("Hey {username}! 👋 Thanks for checking out our post! Here is the link you requested:");
      setModalOpen(false);
      fetchRules();
    } catch (err: any) {
      toast.error(err.message || "Failed to save rule");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ruleId: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`/api/automations/instagram/rules/${ruleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !currentStatus }),
      });
      if (res.ok) {
        toast.success(!currentStatus ? "Rule activated" : "Rule paused");
        fetchRules();
      }
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleDeleteRule = async (ruleId: string, ruleName: string) => {
    if (!confirm(`Delete rule "${ruleName}"?`)) return;
    try {
      const res = await fetch(`/api/automations/instagram/rules/${ruleId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Rule deleted");
        fetchRules();
      }
    } catch {
      toast.error("Failed to delete rule");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <Link
          href="/automations"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Automations
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-pink-500 via-rose-500 to-amber-500 text-white shadow-xs">
                <Camera className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Instagram Creator Automations
              </h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Build automated Comment-to-DM triggers on Reels, Story mention replies, and keyword DM flows.
            </p>
          </div>
          <Button
            onClick={() => setModalOpen(true)}
            className="gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> New DM Automation
          </Button>
        </div>
      </div>

      {/* Rules List */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-xs shadow-xs">
        <CardHeader className="border-b border-border/40 pb-4 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold">Active Automation Triggers</CardTitle>
            <CardDescription className="text-xs">
              Rules scanning your Instagram comments and messages in real time ({rules.length} total)
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchRules}
            disabled={loading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : rules.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center sm:p-12">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pink-500/10 text-pink-400 border border-pink-500/20">
                <Zap className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-semibold">No Active Instagram Automations</h3>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground sm:text-sm">
                Create your first Comment-to-DM rule to automatically send pricing, links, or lead magnets whenever users comment on your Reels.
              </p>
              <Button
                onClick={() => setModalOpen(true)}
                className="mt-6 gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white"
              >
                <Plus className="h-4 w-4" /> Create Your First Rule
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col gap-4 p-4 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-base text-foreground">{rule.name}</span>
                      <Badge
                        variant="secondary"
                        className="bg-pink-500/10 text-pink-400 border-pink-500/30 text-[10px]"
                      >
                        {rule.rule_type === "comment_to_dm" ? "Comment-to-DM" : rule.rule_type}
                      </Badge>
                      {rule.target_type === "all_posts" ? (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          All Posts & Reels
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Specific Post
                        </Badge>
                      )}
                    </div>

                    {/* Keywords */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>Triggers on:</span>
                      {rule.trigger_keywords && rule.trigger_keywords.length > 0 ? (
                        rule.trigger_keywords.map((kw) => (
                          <Badge
                            key={kw}
                            variant="outline"
                            className="bg-black/30 border-pink-500/40 text-pink-300 font-mono text-[11px]"
                          >
                            {kw}
                          </Badge>
                        ))
                      ) : (
                        <Badge variant="outline" className="text-[11px] text-amber-300">
                          Any Comment
                        </Badge>
                      )}
                    </div>

                    {/* DM Snippet */}
                    <p className="text-xs text-muted-foreground/90 bg-muted/30 p-2 rounded-md font-mono line-clamp-1 max-w-xl">
                      &quot;{rule.dm_message}&quot;
                    </p>
                  </div>

                  {/* Right Actions & Stats */}
                  <div className="flex items-center gap-6 self-end sm:self-center">
                    <div className="text-right">
                      <div className="text-sm font-bold text-foreground">
                        {rule.dispatched_count} DMs
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {rule.hit_count} trigger hits
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleActive(rule.id, rule.is_active)}
                        className={`h-8 px-2.5 text-xs gap-1.5 ${
                          rule.is_active ? "text-emerald-400" : "text-muted-foreground"
                        }`}
                      >
                        {rule.is_active ? (
                          <ToggleRight className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <ToggleLeft className="h-5 w-5" />
                        )}
                        <span>{rule.is_active ? "Active" : "Paused"}</span>
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteRule(rule.id, rule.name)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Rule Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2 text-pink-400">
              <Zap className="h-5 w-5" />
              <DialogTitle>Create Instagram DM Automation</DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              Automatically reply to Instagram comments and send private DMs into inboxes.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveRule} className="space-y-4 py-2">
            <div>
              <Label htmlFor="ruleName" className="text-xs font-semibold">
                1. Automation Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="ruleName"
                placeholder="e.g. Reel: Comment PRICE to get Instant Quote"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs font-semibold">2. Trigger Type</Label>
                <select
                  value={ruleType}
                  onChange={(e: any) => setRuleType(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="comment_to_dm">Comment-to-DM (Posts & Reels)</option>
                  <option value="story_mention">Story Mention Reply</option>
                  <option value="story_reply">Story Reaction / Reply</option>
                  <option value="keyword_dm">DM Keyword Trigger</option>
                </select>
              </div>

              <div>
                <Label className="text-xs font-semibold">3. Target Post</Label>
                <select
                  value={targetType}
                  onChange={(e: any) => setTargetType(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="all_posts">All Posts & Reels</option>
                  <option value="specific_post">Specific Post URL</option>
                </select>
              </div>
            </div>

            {targetType === "specific_post" && (
              <div>
                <Label htmlFor="postUrl" className="text-xs">
                  Specific Instagram Post / Reel URL
                </Label>
                <Input
                  id="postUrl"
                  placeholder="https://www.instagram.com/reel/C.../"
                  value={postIdOrUrl}
                  onChange={(e) => setPostIdOrUrl(e.target.value)}
                  className="mt-1 h-9 text-xs font-mono"
                />
              </div>
            )}

            {/* Keywords */}
            <div>
              <Label className="text-xs font-semibold">
                4. Trigger Keywords (User must comment these words)
              </Label>
              <div className="flex gap-2 mt-1">
                <Input
                  placeholder="Type a word (e.g. PRICE, LINK) and press Add"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddKeyword();
                    }
                  }}
                  className="h-9 text-xs uppercase"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddKeyword}
                  className="h-9 text-xs shrink-0"
                >
                  Add
                </Button>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-2">
                {triggerKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-md bg-pink-500/10 border border-pink-500/30 px-2 py-0.5 text-xs font-mono font-medium text-pink-300"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyword(kw)}
                      className="text-pink-400 hover:text-pink-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Public Replies */}
            {ruleType === "comment_to_dm" && (
              <div>
                <Label className="text-xs font-semibold">
                  5. Public Comment Reply Variations (Rotates to prevent spam)
                </Label>
                <div className="flex gap-2 mt-1">
                  <Input
                    placeholder="e.g. Check your DMs! 📩"
                    value={newReplyInput}
                    onChange={(e) => setNewReplyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddReplyVariation();
                      }
                    }}
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddReplyVariation}
                    className="h-9 text-xs shrink-0"
                  >
                    Add
                  </Button>
                </div>

                <div className="space-y-1.5 mt-2">
                  {publicReplies.map((reply, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-md bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground"
                    >
                      <span>&quot;{reply}&quot;</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveReplyVariation(i)}
                        className="text-muted-foreground hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Private DM */}
            <div>
              <Label htmlFor="dmMsg" className="text-xs font-semibold">
                6. Private Instagram DM Message <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="dmMsg"
                rows={3}
                placeholder="Hey {username}! 👋 Thanks for your comment..."
                value={dmMessage}
                onChange={(e) => setDmMessage(e.target.value)}
                required
                className="mt-1 text-xs"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Tip: Use <code className="text-pink-400">{`{username}`}</code> to dynamically insert the user&apos;s Instagram handle.
              </p>
            </div>

            {/* CTA Button */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="btnText" className="text-xs">
                  Action Button Label (Optional)
                </Label>
                <Input
                  id="btnText"
                  placeholder="e.g. View Catalog / Book Call"
                  value={dmButtonText}
                  onChange={(e) => setDmButtonText(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label htmlFor="btnUrl" className="text-xs">
                  Action Button Link (Optional)
                </Label>
                <Input
                  id="btnUrl"
                  placeholder="https://..."
                  value={dmButtonUrl}
                  onChange={(e) => setDmButtonUrl(e.target.value)}
                  className="mt-1 h-9 text-xs font-mono"
                />
              </div>
            </div>

            <DialogFooter className="pt-3 gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setModalOpen(false)}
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
                {saving ? "Saving Rule..." : "Save and Activate Automation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
