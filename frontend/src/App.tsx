import React, { useEffect, useState } from "react";
import { CheckCircle2, CloudOff } from "lucide-react";
import { StandardGlobalLoginShell } from "./components/AuthSignInCard.tsx";
import { StandaloneOfflineAndNativeAppsHub } from "./components/UniversalOperationsKit.tsx";
import { SpmpProvider, useSpmp } from "./context/SpmpContext.tsx";
import { IsolatedStoreHubShell } from "./shells/IsolatedStoreHubShell.tsx";
import { LandingShell } from "./shells/LandingShell.tsx";
import { MarketplaceAndStorefrontShell } from "./shells/MarketplaceAndStorefrontShell.tsx";
import { PlatformAdminShell } from "./shells/PlatformAdminShell.tsx";
import { StoreClientPortalShell } from "./shells/StoreClientPortalShell.tsx";
import { StoreErpLoginShell } from "./shells/StoreErpLoginShell.tsx";
import { StoreWorkspaceShell } from "./shells/StoreWorkspaceShell.tsx";
import { tr } from "./utils/formatters.ts";
import { DynamicBrowserBrandingSync } from "./utils/storeBranding.tsx";

const SpmpShellRouter: React.FC = () => {
  const {
    activeShell,
    toasts,
    lang,
    localDbTelemetry,
    setOfflineArchModalOpen,
  } = useSpmp();
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Listen for Google Maps Platform Demo Key quota exhaustion events
  useEffect(() => {
    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener("gmp-quota-exceeded", handleQuota);
    return () => window.removeEventListener("gmp-quota-exceeded", handleQuota);
  }, []);

  // Lightweight cursor-reactive spotlight variables (--spmp-mx, --spmp-my) for lightable hover cards
  useEffect(() => {
    let rafId = 0;
    const onPointerMove = (ev: PointerEvent) => {
      if (rafId) return;
      const clientX = ev.clientX;
      const clientY = ev.clientY;
      const target = ev.target as HTMLElement | null;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const card = target?.closest<HTMLElement>(
          ".spmp-card, section.rounded-xl, div.rounded-2xl.border, div.rounded-xl.border"
        );
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--spmp-mx", `${Math.round(clientX - rect.left)}px`);
        card.style.setProperty("--spmp-my", `${Math.round(clientY - rect.top)}px`);
      });
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip">
      <DynamicBrowserBrandingSync />
      {gmpQuotaExceeded && (
        <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{" "}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{" "}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex-1">
        {activeShell === "landing" && <LandingShell />}
        {activeShell === "global_login" && <StandardGlobalLoginShell scope="global" />}
        {activeShell === "hub" && <IsolatedStoreHubShell />}
        {activeShell === "store_login" && <StoreErpLoginShell />}
        {(activeShell === "marketplace" || activeShell === "storefront") && (
          <MarketplaceAndStorefrontShell />
        )}
        {activeShell === "portal" && <StoreClientPortalShell />}
        {activeShell === "workspace" && <StoreWorkspaceShell />}
        {activeShell === "admin" && <PlatformAdminShell />}
      </div>

      {/* Global Standalone Local IndexedDB, Offline Sync & Native APK/EXE Modal */}
      <StandaloneOfflineAndNativeAppsHub />

      {/* Non-Intrusive Offline Mode Indicator */}
      {!localDbTelemetry.effectiveOnline && (
        <button
          type="button"
          onClick={() => setOfflineArchModalOpen(true)}
          className="no-print fixed bottom-4 start-3 sm:start-5 z-40 max-w-[calc(100vw-1.5rem)] inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-bold text-white shadow-lg"
        >
          <CloudOff className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {tr(
              lang,
              `وضع العمل بدون إنترنت (IndexedDB نشط · ${localDbTelemetry.queuedCount} بالانتظار)`,
              `Offline Mode Active (Local IndexedDB · ${localDbTelemetry.queuedCount} queued)`
            )}
          </span>
        </button>
      )}

      {/* Localized Toast Feedback Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-4 end-3 sm:end-5 z-50 flex flex-col gap-2 max-w-[calc(100vw-1.5rem)] sm:max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold shadow-lg border border-slate-800 dark:border-emerald-500"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-white shrink-0" />
              <span className="break-words">{toast.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <SpmpProvider>
      <SpmpShellRouter />
    </SpmpProvider>
  );
};

export default App;
