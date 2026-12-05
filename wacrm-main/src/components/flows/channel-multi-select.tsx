"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Globe, Phone } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useDepartment } from "@/contexts/department-context";
import {
  filterChannelsByDepartment,
  findDepartmentForChannel,
} from "@/lib/inbox/conversations";

export interface ChannelItem {
  id: string;
  channel_name: string;
  display_phone_number?: string | null;
  phone_number_id?: string;
  waba_id?: string | null;
  department_id?: string | null;
}

interface ChannelMultiSelectProps {
  channels: ChannelItem[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  className?: string;
  placeholder?: string;
  departmentIdOverride?: string | null;
}

export function getCleanChannelName(name: string, phone?: string | null): string {
  if (!name) return "";
  if (!phone) return name;
  const trimmedPhone = phone.trim();
  if (!trimmedPhone) return name;
  const escaped = trimmedPhone.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`\\s*\\(${escaped}\\)`, "i");
  return name.replace(regex, "").trim() || name;
}

export function formatChannelLabel(name: string, phone?: string | null): string {
  const clean = getCleanChannelName(name, phone);
  const p = phone?.trim();
  return p ? `${clean} (${p})` : clean;
}

export function ChannelMultiSelect({
  channels,
  selectedIds,
  onChange,
  className,
  placeholder = "All Numbers (Global)",
  departmentIdOverride,
}: ChannelMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const { departments, activeDepartmentId } = useDepartment();
  const effectiveDeptId = departmentIdOverride ?? activeDepartmentId;

  const scopedChannels = useMemo(
    () => filterChannelsByDepartment(channels, departments, effectiveDeptId),
    [channels, departments, effectiveDeptId]
  );

  const visibleSelectedIds = useMemo(() => {
    const allowed = new Set(scopedChannels.map((c) => c.id));
    return selectedIds.filter((id) => allowed.has(id));
  }, [selectedIds, scopedChannels]);

  const isGlobal = visibleSelectedIds.length === 0;

  function toggleChannel(id: string) {
    if (visibleSelectedIds.includes(id)) {
      const next = visibleSelectedIds.filter((item) => item !== id);
      onChange(next);
    } else {
      onChange([...visibleSelectedIds, id]);
    }
  }

  function handleSelectAll() {
    onChange(scopedChannels.map((c) => c.id));
  }

  function handleClearToGlobal() {
    onChange([]);
  }

  // Label text for button trigger
  let triggerLabel = placeholder;

  if (visibleSelectedIds.length === 1) {
    const single = scopedChannels.find((c) => c.id === visibleSelectedIds[0]);
    if (single) {
      triggerLabel = formatChannelLabel(
        single.channel_name,
        single.display_phone_number || single.phone_number_id
      );
    }
  } else if (visibleSelectedIds.length > 1) {
    triggerLabel = `${visibleSelectedIds.length} Numbers Selected`;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        className={cn(
          "flex h-9 items-center gap-2 rounded-lg border border-border/80 bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted hover:border-border focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[280px]",
          className
        )}
        title={triggerLabel}
      >
        {isGlobal ? (
          <Globe className="h-3.5 w-3.5 text-sky-400 shrink-0" />
        ) : (
          <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        )}
        <span className="truncate">{triggerLabel}</span>
        <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0 ml-auto opacity-70" />
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-80 p-3 bg-popover border border-border shadow-xl rounded-xl z-50 text-popover-foreground"
      >
        <div className="flex items-center justify-between pb-2 border-b border-border mb-2">
          <span className="text-xs font-semibold text-foreground">
            Target WhatsApp Numbers
          </span>
          <span className="text-[11px] text-muted-foreground">
            {isGlobal
              ? "Runs on all numbers"
              : `${visibleSelectedIds.length} of ${scopedChannels.length} selected`}
          </span>
        </div>

        {/* Option: All Numbers (Global) */}
        <div
          onClick={handleClearToGlobal}
          className={cn(
            "flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition-colors",
            isGlobal
              ? "bg-primary/15 text-primary font-medium"
              : "hover:bg-muted text-foreground"
          )}
        >
          <Checkbox
            checked={isGlobal}
            onCheckedChange={handleClearToGlobal}
            aria-label="All Numbers"
          />
          <Globe className="h-4 w-4 text-sky-400 shrink-0" />
          <div className="flex flex-col">
            <span className="font-medium">All Numbers (Global)</span>
            <span className="text-[10px] text-muted-foreground">
              Runs for incoming messages on any number
            </span>
          </div>
        </div>

        <div className="my-2 border-t border-border" />

        <div className="flex items-center justify-between px-1 mb-1.5">
          <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Select Specific Numbers
          </span>
          {scopedChannels.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[10px] text-primary hover:underline font-medium cursor-pointer"
              >
                Select All
              </button>
              <span className="text-muted-foreground text-[10px]">•</span>
              <button
                type="button"
                onClick={handleClearToGlobal}
                className="text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}
        </div>

        {/* List of Numbers with checkboxes */}
        <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
          {scopedChannels.map((ch) => {
            const isChecked = visibleSelectedIds.includes(ch.id);
            const dept = findDepartmentForChannel(departments, ch);
            return (
              <div
                key={ch.id}
                onClick={() => toggleChannel(ch.id)}
                className={cn(
                  "flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition-colors",
                  isChecked
                    ? "bg-muted font-medium text-foreground"
                    : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                )}
              >
                <Checkbox
                  checked={isChecked}
                  onCheckedChange={() => toggleChannel(ch.id)}
                  aria-label={ch.channel_name}
                />
                <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-foreground font-medium">
                      {getCleanChannelName(ch.channel_name, ch.display_phone_number || ch.phone_number_id)}
                    </span>
                    {dept && (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded px-1.5 py-0.2 text-[9px] font-medium bg-muted/80 text-muted-foreground border border-border/70">
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: dept.color }}
                        />
                        <span className="truncate max-w-[72px]">{dept.name}</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground truncate">
                    {ch.display_phone_number || ch.phone_number_id}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {visibleSelectedIds.length > 0 && (
          <div className="mt-3 pt-2 border-t border-border flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">
              Selected: <strong className="text-foreground">{visibleSelectedIds.length}</strong>
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs px-2.5"
              onClick={() => setOpen(false)}
            >
              Done
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
