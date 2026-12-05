"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { Briefcase, Building2, Camera, ChevronDown, LogOut, Menu, Settings as SettingsIcon, User } from "lucide-react";
import { useWorkspaceMode } from "@/contexts/workspace-mode-context";
import { useDepartment } from "@/contexts/department-context";
import { cn } from "@/lib/utils";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ModeToggle } from "@/components/layout/mode-toggle";

const pageTitles: Record<string, string> = {
  "/dashboard": "dashboard",
  "/inbox": "inbox",
  "/notifications": "notifications",
  "/contacts": "contacts",
  "/pipelines": "pipelines",
  "/broadcasts": "broadcasts",
  "/automations": "automations",
  "/settings": "settings",
};

function getPageTitleKey(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname];
  const match = Object.entries(pageTitles).find(([path]) =>
    pathname.startsWith(path),
  );
  return match ? match[1] : "dashboard";
}

interface HeaderProps {
  /** Wired to the shell's drawer state. Used only on mobile — the
   *  hamburger button is hidden on lg+. */
  onOpenSidebar?: () => void;
}

import { useTranslations } from "next-intl";

export function Header({ onOpenSidebar }: HeaderProps) {
  const t = useTranslations("Header");
  const pathname = usePathname();
  const { profile, signOut } = useAuth();
  const titleKey = getPageTitleKey(pathname);
  const { mode, setMode } = useWorkspaceMode();
  const { departments, activeDepartmentId, activeDepartment, setActiveDepartmentId, canViewAllDepartments } = useDepartment();

  const initial =
    profile?.full_name?.charAt(0)?.toUpperCase() ??
    profile?.email?.charAt(0)?.toUpperCase() ??
    "U";

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {/* Hamburger — mobile only. 44×44 hit target per Apple HIG. */}
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label={t("openMenu")}
          className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">
          {mode === "creator" && pathname.startsWith("/contacts")
            ? "Audience"
            : t(titleKey as string)}
        </h1>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Workspace Mode Switcher: Business (WhatsApp-First) vs Creator (Instagram-First) */}
        <div className="flex items-center rounded-lg border border-border/50 bg-muted/60 p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setMode("business")}
            title="Switch to WhatsApp CRM (WhatsApp-First)"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-all ${mode === "business"
              ? "bg-background text-foreground shadow-xs font-semibold"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("creator")}
            title="Switch to Creator Studio (Instagram-First)"
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-all ${mode === "creator"
              ? "bg-background text-foreground shadow-xs font-semibold"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <Camera className="h-3.5 w-3.5 text-pink-400" />
            <span>Instagram</span>
          </button>
        </div>

        {/* Department / Team Switcher (WhatsApp Business Mode) */}
        {mode === "business" && departments.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80 transition-colors focus:outline-none"
              title="Switch Department (Sales / Support / All)"
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: activeDepartment?.color || "#10b981" }}
              />
              <span className="font-semibold max-w-[100px] truncate sm:max-w-[160px]">
                {activeDepartment ? activeDepartment.name : "All Departments"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 border-border bg-popover shadow-xl">
              {canViewAllDepartments && (
                <>
                  <DropdownMenuItem
                    onClick={() => setActiveDepartmentId("all")}
                    className={cn(
                      "flex items-center justify-between py-1.5 text-xs cursor-pointer",
                      activeDepartmentId === "all" ? "text-primary font-semibold bg-muted/60" : "text-popover-foreground"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>All Departments</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">Consolidated</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              {departments.map((dept) => (
                <DropdownMenuItem
                  key={dept.id}
                  onClick={() => setActiveDepartmentId(dept.id)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 py-1.5 text-xs cursor-pointer",
                    activeDepartmentId === dept.id ? "text-primary font-semibold bg-muted/60" : "text-popover-foreground"
                  )}
                >
                  <div className="flex items-center gap-2 w-full justify-between">
                    <span className="flex items-center gap-2 font-medium">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: dept.color }}
                      />
                      <span>{dept.name}</span>
                    </span>
                    {dept.channels?.length ? (
                      <span className="text-[10px] text-emerald-400 font-mono">
                        {dept.channels.length} {dept.channels.length === 1 ? "number" : "numbers"}
                      </span>
                    ) : null}
                  </div>
                  {dept.channels && dept.channels.length > 0 && (
                    <div className="flex flex-col gap-0.5 pl-4 w-full">
                      {dept.channels.map((ch) => (
                        <span
                          key={ch.id}
                          className="text-[10px] text-muted-foreground font-mono truncate max-w-full"
                        >
                          {ch.display_phone_number || ch.channel_name}
                        </span>
                      ))}
                    </div>
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <ModeToggle />

        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex items-center gap-2 rounded-md px-1 py-1 transition-colors hover:bg-muted/70 focus:bg-muted/70 focus:outline-none data-popup-open:bg-muted/70 sm:gap-3 sm:pl-1 sm:pr-3"
            aria-label={t("openAccountMenu")}
          >
            <Avatar className="size-8">
              {profile?.avatar_url ? (
                <AvatarImage
                  src={profile.avatar_url}
                  alt={profile.full_name ?? t("defaultAvatar")}
                />
              ) : null}
              <AvatarFallback className="bg-primary/10 text-sm font-medium text-primary">
                {initial}
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-sm font-medium text-foreground sm:inline">
              {profile?.full_name ?? t("defaultUser")}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={6}
            className="min-w-56 bg-popover text-popover-foreground ring-border"
          >
            <div className="px-2 py-1.5">
              <p className="truncate text-sm font-medium text-foreground">
                {profile?.full_name ?? t("defaultUser")}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {profile?.email ?? ""}
              </p>
            </div>
            <DropdownMenuSeparator className="bg-border" />
            <DropdownMenuItem
              render={
                <Link
                  href="/settings?tab=profile"
                  className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                />
              }
            >
              <User className="size-4" />
              {t("menuProfile")}
            </DropdownMenuItem>
            <DropdownMenuItem
              render={
                <Link
                  href="/settings"
                  className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                />
              }
            >
              <SettingsIcon className="size-4" />
              {t("menuSettings")}
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-border" />
            <DropdownMenuItem
              onClick={signOut}
              className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
            >
              <LogOut className="size-4" />
              {t("menuSignOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
