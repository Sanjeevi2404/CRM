'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Flame,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import type { InstagramRule } from '@/types';

export function InstagramAutomationsSettings() {
  const [rules, setRules] = useState<InstagramRule[]>([]);
  const [loading, setLoading] = useState(true);

  // Settings
  const [smartAiFilter, setSmartAiFilter] = useState(true);
  const [storyMentionDm, setStoryMentionDm] = useState(true);

  const fetchRules = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/instagram/rules');
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load rules');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-amber-500 to-rose-500 text-white shadow-sm">
              <Zap className="h-4 w-4" />
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              DM Automations Settings
            </h2>
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs font-semibold"
            >
              Creator Studio
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Configure global Comment-to-DM triggers, Story mention auto-replies, and response timing.
          </p>
        </div>

        <Link href="/automations/instagram">
          <Button
            size="sm"
            className="gap-1.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-sm"
          >
            Manage Triggers <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      {/* Active Rules Overview */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">Active Comment-to-DM Triggers</CardTitle>
              <CardDescription className="text-xs">
                Keyword triggers currently scanning comments on your posts and reels
              </CardDescription>
            </div>
            <Link href="/automations/instagram">
              <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                <Plus className="h-3 w-3" /> New Trigger
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex h-24 items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              Loading triggers...
            </div>
          ) : rules.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-medium text-foreground">No DM triggers configured</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Create a trigger like &apos;Comment PRICE for DM&apos; to convert your reel viewers.
              </p>
              <Link href="/automations/instagram" className="mt-3 inline-block">
                <Button size="sm" variant="outline" className="text-xs">
                  Create First Trigger
                </Button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {rules.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{rule.name}</span>
                      {rule.is_active ? (
                        <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]">
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Paused
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                      <span>Keywords: {rule.trigger_keywords.map((k) => `"${k}"`).join(', ')}</span>
                      <span>•</span>
                      <span>{rule.dispatched_count || 0} DMs sent</span>
                    </div>
                  </div>
                  <Link href="/automations/instagram">
                    <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground hover:text-foreground">
                      Edit
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Global Creator Engine Toggles */}
      <Card className="border-border/60 bg-card/60 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Engine Preferences</CardTitle>
          <CardDescription className="text-xs">
            Fine-tune automation behaviors across all Instagram handles
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">Smart AI Keyword Matching</Label>
              <p className="text-xs text-muted-foreground">
                Matches typos and natural variations (e.g. &quot;price plz&quot; matches keyword &quot;price&quot;)
              </p>
            </div>
            <Switch
              checked={smartAiFilter}
              onCheckedChange={setSmartAiFilter}
            />
          </div>

          <div className="flex items-center justify-between border-t border-border/40 pt-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">Auto-Thank Story Mentions</Label>
              <p className="text-xs text-muted-foreground">
                Automatically send a DM thank you with a special perk whenever a follower tags you in their story
              </p>
            </div>
            <Switch
              checked={storyMentionDm}
              onCheckedChange={setStoryMentionDm}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
