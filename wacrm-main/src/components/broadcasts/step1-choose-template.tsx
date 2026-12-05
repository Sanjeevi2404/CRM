'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, FileText, ArrowRight, Phone, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  type ChannelItem,
  formatChannelLabel,
} from '@/components/flows/channel-multi-select';
import { useDepartment } from '@/contexts/department-context';
import { findDepartmentForChannel } from '@/lib/inbox/conversations';

const categoryColors: Record<string, string> = {
  Marketing: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  Utility: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  Authentication: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
};

interface Step1Props {
  selectedTemplate: MessageTemplate | null;
  onSelect: (template: MessageTemplate) => void;
  onNext: () => void;
  onBack: () => void;
  channels?: ChannelItem[];
  channelsLoaded?: boolean;
  selectedChannelId?: string;
  onChannelIdChange?: (id: string) => void;
}

export function Step1ChooseTemplate({
  selectedTemplate,
  onSelect,
  onNext,
  onBack,
  channels = [],
  channelsLoaded = true,
  selectedChannelId = '',
  onChannelIdChange,
}: Step1Props) {
  const t = useTranslations('Broadcasts.wizard');
  const { departments } = useDepartment();
  const [allTemplates, setAllTemplates] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) ?? channels[0] ?? null,
    [channels, selectedChannelId],
  );
  const selectedWabaId = selectedChannel?.waba_id ?? null;

  const templates = useMemo(() => {
    if (!selectedWabaId) return allTemplates;
    return allTemplates.filter((tpl) => tpl.waba_id === selectedWabaId);
  }, [allTemplates, selectedWabaId]);

  const fetchTemplates = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const supabase = createClient();
      // Only APPROVED templates can be sent via Meta — anything else
      // would 400 at broadcast time. Fetch once in parallel with channels
      // and filter by the selected number's WABA in memory.
      const { data, error: fetchError } = await supabase
        .from('message_templates')
        .select('*')
        .eq('status', 'APPROVED')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setAllTemplates(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('chooseTemplate.errorLoad'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  async function handleSyncSelectedChannel() {
    if (!selectedChannel) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/whatsapp/templates/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel_id: selectedChannel.id,
          waba_id: selectedChannel.waba_id,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to sync templates from Meta');
      }
      toast.success(`Synced ${json.total ?? 0} templates for ${selectedChannel.channel_name}`);
      await fetchTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to sync templates');
    } finally {
      setSyncing(false);
    }
  }

  if (loading || !channelsLoaded || (channels.length > 0 && !selectedWabaId)) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2">
        <p className="text-sm text-red-400">{error}</p>
      </div>
    );
  }

  const selectedChannelLabel = selectedChannel
    ? formatChannelLabel(
        selectedChannel.channel_name,
        selectedChannel.display_phone_number || selectedChannel.phone_number_id,
      )
    : 'Default Connected Number';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t('chooseTemplate.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('chooseTemplate.subtitle')}
          </p>
        </div>

        {channels.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <Select
              value={selectedChannel?.id ?? ''}
              onValueChange={(val) => {
                if (val && onChannelIdChange) onChannelIdChange(val);
              }}
            >
              <SelectTrigger className="h-9 min-w-[240px] max-w-xs bg-muted border-border text-foreground text-xs">
                <SelectValue placeholder="Select WhatsApp Number">
                  <span className="flex items-center gap-2 truncate">
                    <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{selectedChannelLabel}</span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} align="start" className="w-auto min-w-[290px] border-border bg-popover text-popover-foreground">
                {channels.map((ch) => {
                  const label = formatChannelLabel(
                    ch.channel_name,
                    ch.display_phone_number || ch.phone_number_id,
                  );
                  const dept = findDepartmentForChannel(departments, ch);
                  return (
                    <SelectItem key={ch.id} value={ch.id} className="whitespace-nowrap">
                      <span className="flex items-center justify-between gap-2.5 w-full">
                        <span className="flex items-center gap-2">
                          <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          <span>{label}</span>
                        </span>
                        {dept && (
                          <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground border border-border/70 shrink-0">
                            <span
                              className="h-1.5 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: dept.color }}
                            />
                            {dept.name}
                          </span>
                        )}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSyncSelectedChannel}
              disabled={syncing || !selectedChannel}
              className="h-9 gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync
            </Button>
          </div>
        )}
      </div>

      {templates.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-border bg-card/50 px-4 text-center">
          <FileText className="mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {selectedChannel
              ? `No approved Meta templates found for ${selectedChannelLabel}`
              : t('chooseTemplate.noTemplates')}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t('chooseTemplate.createFirst')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => {
            const isSelected = selectedTemplate?.id === template.id;
            const isHelloWorld = template.name.toLowerCase() === 'hello_world';
            const catColor = categoryColors[template.category] ?? categoryColors.Utility;

            return (
              <button
                key={template.id}
                onClick={() => onSelect(template)}
                className={`flex flex-col gap-3 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-border bg-card/50 hover:border-border hover:bg-card'
                }`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <h3 className="min-w-0 flex-1 break-all text-sm font-medium text-foreground">
                    {template.name}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isHelloWorld && (
                      <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400">
                        Test Only
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${catColor}`}
                    >
                      {template.category}
                    </span>
                  </div>
                </div>
                {isHelloWorld && (
                  <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] leading-relaxed text-amber-300">
                    ⚠️ Meta only permits <strong>hello_world</strong> on sandbox test numbers. Sending from a live registered number will fail with error <code>#131058</code>. Please select a custom approved template.
                  </p>
                )}
                <p className="line-clamp-3 text-xs text-muted-foreground">{template.body_text}</p>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span>{template.language ?? 'en_US'}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedTemplate?.name.toLowerCase() === 'hello_world' && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
          <strong>Notice:</strong> The <code>hello_world</code> template is restricted by Meta to public sandbox test numbers only. Live business phone numbers cannot send it. We strongly recommend selecting one of your approved custom templates instead.
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button variant="outline" onClick={onBack} className="border-border text-muted-foreground">
          {t('back')}
        </Button>
        <Button
          onClick={onNext}
          disabled={!selectedTemplate}
          className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {t('next')}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
