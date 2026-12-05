"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { WhatsAppConfig as WhatsAppConfigType } from "@/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImageDown,
  Loader2,
  ShieldCheck,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

const MASKED_TOKEN = "••••••••";

type RegistrationProbe = {
  live: boolean;
  checks: Record<string, boolean | null>;
  errors?: string[];
  last_registration_error?: string | null;
  registered_at?: string | null;
  subscribed_apps_at?: string | null;
};

interface WhatsAppWorkspaceSettingsProps {
  /** Increment to force a reload when connected channels change. */
  refreshSignal?: number;
}

export function WhatsAppWorkspaceSettings({
  refreshSignal = 0,
}: WhatsAppWorkspaceSettingsProps) {
  const t = useTranslations("Settings.whatsapp");
  const supabase = createClient();
  const { user, accountId, loading: authLoading, profileLoading, canEditSettings } =
    useAuth();

  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<WhatsAppConfigType | null>(null);
  const [verifyToken, setVerifyToken] = useState("");
  const [verifyEdited, setVerifyEdited] = useState(false);
  const [savingVerify, setSavingVerify] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [mirrorMedia, setMirrorMedia] = useState(true);
  const [savingMirror, setSavingMirror] = useState(false);

  const [verifyingRegistration, setVerifyingRegistration] = useState(false);
  const [registrationProbe, setRegistrationProbe] =
    useState<RegistrationProbe | null>(null);

  const loadedAccountRef = useRef<string | null>(null);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/whatsapp/webhook`
      : "";

  const loadConfig = useCallback(
    async (acctId: string) => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from("whatsapp_config")
          .select("*")
          .eq("account_id", acctId)
          .maybeSingle();

        if (error) {
          console.error("Failed to load whatsapp_config:", error);
        }

        if (data) {
          setConfig(data);
          setVerifyToken(data.verify_token ? MASKED_TOKEN : "");
          setVerifyEdited(false);
          setMirrorMedia(data.mirror_inbound_media !== false);
        } else {
          setConfig(null);
          setVerifyToken("");
          setVerifyEdited(false);
          setMirrorMedia(true);
        }
      } catch (err) {
        console.error("Failed to load workspace WhatsApp settings:", err);
      } finally {
        setLoading(false);
      }
    },
    [supabase]
  );

  useEffect(() => {
    if (authLoading || profileLoading) return;
    if (!user || !accountId) {
      loadedAccountRef.current = null;
      setLoading(false);
      return;
    }
    loadedAccountRef.current = accountId;
    loadConfig(accountId);
  }, [authLoading, profileLoading, user, accountId, refreshSignal, loadConfig]);

  const handleCopyWebhookUrl = () => {
    if (!webhookUrl) return;
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
    toast.success(t("webhookCopied"));
  };

  const handleSaveVerifyToken = async () => {
    const trimmed = verifyToken.trim();
    if (!trimmed || trimmed === MASKED_TOKEN) {
      toast.error("Enter a new Webhook Verify Token before saving.");
      return;
    }
    setSavingVerify(true);
    try {
      const res = await fetch("/api/whatsapp/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verify_token: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save verify token");
      }
      toast.success("Webhook verify token updated");
      setVerifyToken(MASKED_TOKEN);
      setVerifyEdited(false);
      if (accountId) await loadConfig(accountId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save verify token");
    } finally {
      setSavingVerify(false);
    }
  };

  const handleToggleMirrorMedia = async (next: boolean) => {
    if (!config || !accountId || savingMirror) return;
    const previous = mirrorMedia;
    setMirrorMedia(next);
    setSavingMirror(true);
    try {
      const res = await fetch("/api/whatsapp/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mirror_inbound_media: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t("mirrorInboundSaveFailed"));
      }
      setConfig({ ...config, mirror_inbound_media: next });
      toast.success(
        next
          ? "Inbound media mirroring enabled"
          : "Inbound media mirroring disabled"
      );
    } catch (err) {
      console.error("Failed to update media retention setting:", err);
      setMirrorMedia(previous);
      toast.error(
        err instanceof Error ? err.message : t("mirrorInboundSaveFailed")
      );
    } finally {
      setSavingMirror(false);
    }
  };

  const handleVerifyRegistration = async () => {
    setVerifyingRegistration(true);
    setRegistrationProbe(null);
    try {
      const res = await fetch("/api/whatsapp/config/verify-registration", {
        method: "GET",
      });
      const data = (await res.json()) as RegistrationProbe;
      setRegistrationProbe(data);
      if (data.live) {
        toast.success(t("fullyWired"));
      } else {
        toast.error(t("notFullyRegistered"), { duration: 6000 });
      }
      if (accountId) await loadConfig(accountId);
    } catch (err) {
      console.error("verify-registration failed:", err);
      toast.error(t("verifyEndpointUnreachable"));
    } finally {
      setVerifyingRegistration(false);
    }
  };

  const isRegistered = Boolean(config?.registered_at);
  const lastRegistrationError = config?.last_registration_error ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      {/* Left: Webhook, Diagnostics & Media Settings */}
      <div className="space-y-6">
        {/* Webhook & Media Settings */}
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm shadow-sm">
          <CardHeader className="border-b border-border/40 pb-4">
            <div className="flex items-center gap-2">
              <Webhook className="h-4 w-4 text-emerald-400" />
              <CardTitle className="text-base font-semibold">
                {t("webhookTitle")} & Media
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              {t("webhookDesc")}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            {/* Callback URL */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                {t("webhookUrl")}
              </Label>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={webhookUrl}
                  className="h-9 bg-muted/60 border-border text-muted-foreground font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyWebhookUrl}
                  className="h-9 shrink-0 gap-1.5 px-3 text-xs"
                >
                  {copiedWebhook ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </Button>
              </div>
            </div>

            {/* Webhook Verify Token */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                {t("webhookVerifyToken")}
              </Label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder={t("webhookVerifyTokenPlaceholder")}
                  value={verifyToken}
                  onChange={(e) => {
                    setVerifyToken(e.target.value);
                    setVerifyEdited(true);
                  }}
                  onFocus={() => {
                    if (verifyToken === MASKED_TOKEN) {
                      setVerifyToken("");
                      setVerifyEdited(true);
                    }
                  }}
                  disabled={!config || !canEditSettings}
                  className="h-9 bg-muted/60 border-border text-foreground placeholder:text-muted-foreground font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    savingVerify ||
                    !config ||
                    !canEditSettings ||
                    !verifyEdited ||
                    !verifyToken.trim()
                  }
                  onClick={handleSaveVerifyToken}
                  className="h-9 shrink-0 text-xs"
                >
                  {savingVerify ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Save Token"
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {config?.verify_token && !verifyEdited
                  ? t("webhookVerifyTokenSaved")
                  : t("webhookVerifyTokenHint")}
              </p>
            </div>

            {/* Inbound Media Mirroring */}
            <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <ImageDown className="h-4 w-4 text-emerald-400" />
                    {t("mirrorInbound")}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("mirrorInboundDesc")}
                  </p>
                  {!mirrorMedia && (
                    <p className="text-[11px] text-amber-500">
                      {t("mirrorInboundOffWarning")}
                    </p>
                  )}
                </div>
                <Switch
                  checked={mirrorMedia}
                  onCheckedChange={handleToggleMirrorMedia}
                  disabled={loading || !config || savingMirror || !canEditSettings}
                  aria-label={t("mirrorInbound")}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Webhook & Registration Diagnostics */}
        {config && (
          <Card className="border-border/60 bg-card/60 backdrop-blur-sm shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <CardTitle className="text-base font-semibold">
                    Meta Webhook & Registration Check
                  </CardTitle>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleVerifyRegistration}
                  disabled={verifyingRegistration}
                  className="h-8 gap-1.5 text-xs"
                >
                  {verifyingRegistration ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {t("verifyWithMeta")}
                </Button>
              </div>
              <CardDescription className="text-xs">
                Confirm your default WhatsApp Business Account is subscribed to Meta webhooks and ready to receive inbound messages.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              <Alert
                className={
                  isRegistered
                    ? "bg-emerald-950/25 border-emerald-700/40"
                    : "bg-amber-950/25 border-amber-700/40"
                }
              >
                <div className="flex items-center gap-2">
                  {isRegistered ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  )}
                  <AlertTitle
                    className={`mb-0 text-sm ${
                      isRegistered ? "text-emerald-200" : "text-amber-200"
                    }`}
                  >
                    {isRegistered ? t("registered") : t("notRegistered")}
                  </AlertTitle>
                </div>
                <AlertDescription className="text-muted-foreground mt-1.5 text-xs leading-relaxed">
                  {isRegistered ? (
                    <span
                      dangerouslySetInnerHTML={{
                        __html: t("subscribedSince", {
                          date: config.registered_at
                            ? new Date(config.registered_at).toLocaleString()
                            : t("unknownDate"),
                        }),
                      }}
                    />
                  ) : lastRegistrationError ? (
                    <>
                      {t("lastAttemptFailed")}
                      <span className="text-rose-300">
                        &quot;{lastRegistrationError}&quot;
                      </span>
                      . {t("retryHint")}
                    </>
                  ) : (
                    <>{t("noRegistrationHint")}</>
                  )}
                </AlertDescription>
              </Alert>

              {registrationProbe && (
                <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 space-y-1.5 text-xs">
                  <p className="font-medium text-foreground">
                    {t("diagnosticLastRun")}{" "}
                    <span
                      className={
                        registrationProbe.live
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }
                    >
                      {registrationProbe.live ? t("live") : t("notLive")}
                    </span>
                  </p>
                  <ul className="space-y-1 text-muted-foreground">
                    {Object.entries(registrationProbe.checks).map(([k, v]) => (
                      <li key={k} className="flex items-center gap-1.5">
                        {v === true ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : v === false ? (
                          <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <span className="h-3.5 w-3.5 rounded-full border border-border shrink-0" />
                        )}
                        <code className="text-[11px] text-foreground/80">
                          {k}
                        </code>
                      </li>
                    ))}
                  </ul>
                  {(registrationProbe.errors ?? []).length > 0 && (
                    <ul className="pt-1 space-y-0.5 text-rose-300 text-[11px]">
                      {registrationProbe.errors?.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right: Setup Instructions */}
      <div>
        <Card className="border-border/60 bg-card/60 backdrop-blur-sm shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              {t("setupInstructions")}
            </CardTitle>
            <CardDescription className="text-xs">
              {t("setupInstructionsDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Accordion>
              <AccordionItem className="border-border">
                <AccordionTrigger className="text-xs sm:text-sm text-muted-foreground hover:text-foreground hover:no-underline">
                  <span className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                      1
                    </span>
                    {t("step1")}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground">
                  <ol className="list-decimal list-inside space-y-1 text-xs">
                    <li dangerouslySetInnerHTML={{ __html: t("step1_1") }} />
                    <li>{t("step1_2")}</li>
                    <li>{t("step1_3")}</li>
                    <li>{t("step1_4")}</li>
                  </ol>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem className="border-border">
                <AccordionTrigger className="text-xs sm:text-sm text-muted-foreground hover:text-foreground hover:no-underline">
                  <span className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                      2
                    </span>
                    {t("step2")}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground">
                  <ol className="list-decimal list-inside space-y-1 text-xs">
                    <li>{t("step2_1")}</li>
                    <li>{t("step2_2")}</li>
                    <li>{t("step2_3")}</li>
                  </ol>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem className="border-border">
                <AccordionTrigger className="text-xs sm:text-sm text-muted-foreground hover:text-foreground hover:no-underline">
                  <span className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                      3
                    </span>
                    {t("step3")}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground">
                  <ol className="list-decimal list-inside space-y-1 text-xs">
                    <li>{t("step3_1")}</li>
                    <li dangerouslySetInnerHTML={{ __html: t.raw("step3_2") }} />
                    <li dangerouslySetInnerHTML={{ __html: t.raw("step3_3") }} />
                    <li dangerouslySetInnerHTML={{ __html: t.raw("step3_4") }} />
                  </ol>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem className="border-border">
                <AccordionTrigger className="text-xs sm:text-sm text-muted-foreground hover:text-foreground hover:no-underline">
                  <span className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                      4
                    </span>
                    {t("step4")}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground">
                  <ol className="list-decimal list-inside space-y-1 text-xs">
                    <li>{t("step4_1")}</li>
                    <li>{t("step4_2")}</li>
                    <li dangerouslySetInnerHTML={{ __html: t.raw("step4_3") }} />
                    <li dangerouslySetInnerHTML={{ __html: t.raw("step4_4") }} />
                    <li>{t("step4_5")}</li>
                  </ol>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <div className="mt-4 pt-3 border-t border-border">
              <a
                href="https://developers.facebook.com/docs/whatsapp/cloud-api/get-started"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t("metaDocs")}
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
