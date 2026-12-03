"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Filter,
  Flame,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import type { InstagramAudienceMember } from "@/types";

export function InstagramAudienceView() {
  const [audience, setAudience] = useState<InstagramAudienceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);

  // Add form fields
  const [formUsername, setFormUsername] = useState("");
  const [formName, setFormName] = useState("");
  const [formTrigger, setFormTrigger] = useState("Reel: 'PRICE' to DM");
  const [formFollowers, setFormFollowers] = useState("1200");
  const [formLastComment, setFormLastComment] = useState("");
  const [formLastDm, setFormLastDm] = useState("");
  const [formStatus, setFormStatus] = useState<"sent" | "replied" | "qualified" | "customer">("sent");
  const [formTags, setFormTags] = useState("Warm Lead");

  const fetchAudience = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`/api/contacts/instagram-audience?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAudience(data.audience || []);
      } else {
        toast.error("Failed to load Instagram audience");
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error loading audience");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAudience();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchAudience]);

  // Quick stats
  const stats = useMemo(() => {
    const total = audience.length;
    const replied = audience.filter((a) => a.dm_status === "replied").length;
    const qualified = audience.filter((a) => a.dm_status === "qualified").length;
    const customers = audience.filter((a) => a.dm_status === "customer").length;
    return { total, replied, qualified, customers };
  }, [audience]);

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUsername.trim()) {
      toast.error("Please provide an Instagram @username");
      return;
    }

    setSavingAdd(true);
    try {
      const parsedTags = formTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch("/api/contacts/instagram-audience", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formUsername,
          name: formName || null,
          trigger_source: formTrigger || "Manual Add",
          followers_count: parseInt(formFollowers, 10) || 0,
          last_comment_text: formLastComment || null,
          last_dm_text: formLastDm || null,
          dm_status: formStatus,
          tags: parsedTags,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add fan");

      toast.success(`@${data.member.username} added to Instagram audience!`);
      setAddModalOpen(false);
      setFormUsername("");
      setFormName("");
      setFormLastComment("");
      setFormLastDm("");
      fetchAudience();
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSavingAdd(false);
    }
  };

  const handleUpdateStatus = async (
    id: string,
    newStatus: "sent" | "replied" | "qualified" | "customer"
  ) => {
    try {
      const res = await fetch(`/api/contacts/instagram-audience/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dm_status: newStatus }),
      });
      if (res.ok) {
        toast.success(`Status updated to ${newStatus}`);
        setAudience((prev) =>
          prev.map((item) => (item.id === id ? { ...item, dm_status: newStatus } : item))
        );
      } else {
        toast.error("Failed to update status");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const handleDeleteMember = async (id: string, username: string) => {
    if (!confirm(`Remove @${username} from Instagram Audience?`)) return;
    try {
      const res = await fetch(`/api/contacts/instagram-audience/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`@${username} removed`);
        setAudience((prev) => prev.filter((a) => a.id !== id));
      } else {
        toast.error("Failed to delete");
      }
    } catch {
      toast.error("Network error");
    }
  };

  const formatFollowers = (count: number) => {
    if (!count) return "0";
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
    return count.toString();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white shadow-sm">
              <Camera className="h-4 w-4" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Instagram Audience
            </h1>
            <Badge
              variant="outline"
              className="border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs font-semibold"
            >
              Creator Studio
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your Instagram followers, commenters converted via Comment-to-DM, and active fan leads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/automations/instagram">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              DM Triggers
            </Button>
          </Link>
          <Button
            onClick={() => setAddModalOpen(true)}
            size="sm"
            className="gap-1.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add Fan / Lead
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Audience
            </CardTitle>
            <Users className="h-4 w-4 text-purple-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Unique Instagram fans engaged
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Replied to DMs
            </CardTitle>
            <MessageCircle className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.replied}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Conversations active in DM
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Qualified Leads
            </CardTitle>
            <Flame className="h-4 w-4 text-rose-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.qualified}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              High intent / product interest
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Paying Customers
            </CardTitle>
            <UserCheck className="h-4 w-4 text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.customers}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Purchased courses, templates or kits
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by @username, name, trigger..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All" },
            { id: "sent", label: "DM Sent" },
            { id: "replied", label: "Replied" },
            { id: "qualified", label: "Qualified" },
            { id: "customer", label: "Customers" },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                statusFilter === pill.id
                  ? "bg-purple-600 text-white shadow-sm"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {pill.label}
            </button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={fetchAudience}
            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Audience Table */}
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow className="border-border/60">
              <TableHead className="w-[280px]">Instagram User</TableHead>
              <TableHead>Trigger Source</TableHead>
              <TableHead className="min-w-[180px]">Last Comment / Reel</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead>Captured</TableHead>
              <TableHead className="w-[60px] text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                    Loading Instagram audience...
                  </div>
                </TableCell>
              </TableRow>
            ) : audience.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-48 text-center">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-500/10 text-purple-400">
                      <Camera className="h-5 w-5" />
                    </div>
                    <p className="font-medium text-foreground">No Instagram audience found</p>
                    <p className="text-xs text-muted-foreground max-w-sm">
                      Fans who comment trigger keywords or message your Instagram profile will appear here automatically.
                    </p>
                    <Button
                      onClick={() => setAddModalOpen(true)}
                      size="sm"
                      variant="outline"
                      className="mt-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Demo Fan
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              audience.map((fan) => (
                <TableRow key={fan.id} className="border-border/40 hover:bg-muted/20">
                  {/* User Profile */}
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Avatar className="h-10 w-10 ring-2 ring-gradient-to-tr ring-pink-500/50">
                          <AvatarImage src={fan.profile_picture_url || undefined} />
                          <AvatarFallback className="bg-gradient-to-tr from-purple-700 to-pink-600 text-white font-semibold text-xs">
                            {fan.username.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`https://instagram.com/${fan.username}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-foreground hover:text-purple-400 text-sm truncate flex items-center gap-1"
                          >
                            @{fan.username}
                            <ExternalLink className="h-3 w-3 text-muted-foreground" />
                          </a>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {fan.name && <span>{fan.name}</span>}
                          {fan.followers_count > 0 && (
                            <>
                              <span>•</span>
                              <span className="text-[11px] font-medium text-muted-foreground">
                                {formatFollowers(fan.followers_count)} followers
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  {/* Trigger Source */}
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className="gap-1 bg-purple-500/10 text-purple-400 border border-purple-500/20 text-xs font-normal"
                    >
                      <Sparkles className="h-3 w-3" />
                      {fan.trigger_source || "Comment to DM"}
                    </Badge>
                  </TableCell>

                  {/* Last Comment */}
                  <TableCell>
                    {fan.last_comment_text ? (
                      <div className="text-xs text-foreground/90 max-w-[240px] truncate italic bg-muted/30 px-2 py-1 rounded border border-border/40">
                        &quot;{fan.last_comment_text}&quot;
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>

                  {/* Status Badge */}
                  <TableCell>
                    {fan.dm_status === "customer" ? (
                      <Badge className="bg-amber-500/15 text-amber-300 border-amber-500/30 text-xs">
                        Customer
                      </Badge>
                    ) : fan.dm_status === "qualified" ? (
                      <Badge className="bg-indigo-500/15 text-indigo-300 border-indigo-500/30 text-xs">
                        Qualified
                      </Badge>
                    ) : fan.dm_status === "replied" ? (
                      <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30 text-xs">
                        Replied
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground text-xs">
                        DM Sent
                      </Badge>
                    )}
                  </TableCell>

                  {/* Tags */}
                  <TableCell>
                    <div className="flex flex-wrap gap-1 max-w-[160px]">
                      {fan.tags && fan.tags.length > 0 ? (
                        fan.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/60"
                          >
                            {tag}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </div>
                  </TableCell>

                  {/* Date */}
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatDistanceToNow(new Date(fan.created_at), { addSuffix: true })}
                  </TableCell>

                  {/* Dropdown Menu */}
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          />
                        }
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuLabel className="text-xs">
                          Manage @{fan.username}
                        </DropdownMenuLabel>
                        <Link href="/inbox">
                          <DropdownMenuItem className="cursor-pointer gap-2 text-xs">
                            <MessageCircle className="h-3.5 w-3.5 text-purple-400" />
                            Open Direct Message
                          </DropdownMenuItem>
                        </Link>
                        <DropdownMenuItem
                          onClick={() => {
                            navigator.clipboard.writeText(`https://instagram.com/${fan.username}`);
                            toast.success("Profile URL copied");
                          }}
                          className="cursor-pointer gap-2 text-xs"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Profile Link
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-[10px] text-muted-foreground">
                          Mark DM Status
                        </DropdownMenuLabel>
                        <DropdownMenuItem
                          onClick={() => handleUpdateStatus(fan.id, "replied")}
                          className="cursor-pointer text-xs"
                        >
                          Mark as Replied
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleUpdateStatus(fan.id, "qualified")}
                          className="cursor-pointer text-xs"
                        >
                          Mark as Qualified
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleUpdateStatus(fan.id, "customer")}
                          className="cursor-pointer text-xs"
                        >
                          Mark as Customer
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => handleDeleteMember(fan.id, fan.username)}
                          className="cursor-pointer text-xs text-rose-500 focus:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-2" />
                          Delete from Audience
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add Fan Modal */}
      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-purple-400" />
              Add Instagram Fan / Lead
            </DialogTitle>
            <DialogDescription>
              Record an Instagram follower or commenter to track their DM conversion.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateMember} className="space-y-4 py-2">
            <div>
              <Label htmlFor="igUsername" className="text-xs font-semibold">
                Instagram Username <span className="text-rose-500">*</span>
              </Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                  @
                </span>
                <Input
                  id="igUsername"
                  placeholder="creativestudio"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  className="pl-7 h-9 text-xs"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="igName" className="text-xs">
                  Full Name
                </Label>
                <Input
                  id="igName"
                  placeholder="Alex Rivera"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label htmlFor="igFollowers" className="text-xs">
                  Follower Count
                </Label>
                <Input
                  id="igFollowers"
                  type="number"
                  placeholder="4500"
                  value={formFollowers}
                  onChange={(e) => setFormFollowers(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="igTrigger" className="text-xs">
                Trigger Source
              </Label>
              <Input
                id="igTrigger"
                placeholder="e.g. Reel: 'PRICE' to DM, Story Mention"
                value={formTrigger}
                onChange={(e) => setFormTrigger(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <Label htmlFor="igLastComment" className="text-xs">
                Their Comment (optional)
              </Label>
              <Input
                id="igLastComment"
                placeholder="PRICE please!"
                value={formLastComment}
                onChange={(e) => setFormLastComment(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="igStatus" className="text-xs">
                  Initial Status
                </Label>
                <select
                  id="igStatus"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as any)}
                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="sent">DM Sent</option>
                  <option value="replied">Replied</option>
                  <option value="qualified">Qualified</option>
                  <option value="customer">Customer</option>
                </select>
              </div>

              <div>
                <Label htmlFor="igTags" className="text-xs">
                  Tags (comma separated)
                </Label>
                <Input
                  id="igTags"
                  placeholder="Warm Lead, Reel 14"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={savingAdd}
                className="bg-purple-600 hover:bg-purple-500 text-white"
              >
                {savingAdd ? "Saving..." : "Save to Audience"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
