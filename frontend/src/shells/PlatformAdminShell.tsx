import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  ClipboardCheck,
  Compass,
  CreditCard,
  Database,
  FileText,
  Globe,
  KeyRound,
  LayoutGrid,
  Lock,
  Menu,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  UserRoundCog,
  Users,
  X,
} from "lucide-react";
import {
  ActiveSessionsPanel,
  AuthSignInCard,
  ChangePasswordForm,
  type LoginSuccessPayload,
} from "../components/AuthSignInCard.tsx";
import { StoreLogo, UserAvatar } from "../components/BrandImages.tsx";
import { ProcessingModal, type ProcessingStatus } from "../components/ProcessingModal.tsx";
import { SpmpGoogleMapsHub } from "../components/SpmpGoogleMapsHub.tsx";
import {
  HeaderStandaloneAndThemeControls,
  StandaloneOfflineAndNativeAppsHub,
  UnifiedApprovalsAndDraftsCenter,
  UniversalFormOpsBar,
} from "../components/UniversalOperationsKit.tsx";
import { useSpmp } from "../context/SpmpContext.tsx";
import type {
  AccentThemeId,
  Currency,
  GlowIntensityId,
  PartVertical,
  PlanTierId,
  PlatformStudioConfig,
} from "../types/spmp.ts";
import {
  authHeaders,
  clearAuthToken,
  getAuthToken,
  getAuthTokenKind,
  setAuthToken,
  useAuthToken,
} from "../utils/authSession.ts";
import {
  formatDateTimeDdMmYyyy,
  formatMoney,
  labelPaymentMethod,
  labelVertical,
  tr,
} from "../utils/formatters.ts";

const ADMIN_ROLES = ["PLATFORM_ADMIN", "SUPER_ADMIN", "OPS_SUPPORT"];

type AdminSectionId =
  | "platform_overview"
  | "all_stores"
  | "platform_users"
  | "landing_studio"
  | "plans_quotas"
  | "approvals_drafts"
  | "geo_maps"
  | "offline_native_arch"
  | "audit_log";

interface GlobalSessionRow {
  session_id: string;
  user_id?: string;
  email?: string;
  full_name?: string;
  platform_role?: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
  last_seen_at: string;
  is_current?: boolean;
}

export const PlatformAdminShell: React.FC = () => {
  const authToken = useAuthToken();
  const adminJobs = usePlatformAdminJobs(authToken);
  const {
    state,
    lang,
    setLang,
    theme,
    setTheme,
    navigateTo,
    setActiveStoreSlug,
    adminLocked,
    setAdminLocked,
    createStore,
    toggleStoreActive,
    updateStoreBranding,
    updatePlanDefinition,
    reviewPaymentProof,
    resetSampleData,
    accentTheme,
    setAccentTheme,
    glowIntensity,
    setGlowIntensity,
    updatePlatformStudioConfig,
    resetPlatformStudioConfig,
    saveOperationalDraft,
    submitOperationalApproval,
    localDbTelemetry,
    showToast,
  } = useSpmp();

  const [section, setSection] = useState<AdminSectionId>("platform_overview");
  const [adminGateNotice, setAdminGateNotice] = useState("");
  const [sidebarVisible, setSidebarVisible] = useState<boolean>(true);
  const [panelOpen, setPanelOpen] = useState<boolean>(false);
  const [panelTab, setPanelTab] = useState<"user_profile" | "store_profile">("user_profile");
  const [procModal, setProcModal] = useState<{
    open: boolean;
    status: ProcessingStatus;
    title: string;
    message?: string;
  }>({ open: false, status: "idle", title: "" });

  const [meData, setMeData] = useState<Record<string, unknown> | null>(null);
  const [adminUsers, setAdminUsers] = useState<Array<Record<string, unknown>>>([]);
  const [globalSessions, setGlobalSessions] = useState<GlobalSessionRow[]>([]);
  const [usersSearch, setUsersSearch] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState("STORE_USER");
  const [tempResetPwByUser, setTempResetPwByUser] = useState<Record<string, string>>({});

  // Store Profile & Subdomain Drawer
  const [selectedStoreSlugForProfile, setSelectedStoreSlugForProfile] = useState<string>(
    state.stores[0]?.slug || "sanaa-auto-parts"
  );
  const [storeProfileForm, setStoreProfileForm] = useState<Record<string, string>>({
    brand_name_ar: "",
    brand_name_en: "",
    logo_url: "",
    city: "",
    phone: "",
    whatsapp: "",
    support_email: "",
    working_hours: "",
    tax_or_cr_number: "",
    custom_domain: "",
    subdomain_host: "",
  });
  const [avatarUploadBusy, setAvatarUploadBusy] = useState(false);
  const [logoUploadBusy, setLogoUploadBusy] = useState(false);

  // Landing Studio local working form synced with state.platformConfig
  const [studioForm, setStudioForm] = useState<PlatformStudioConfig>(state.platformConfig);
  useEffect(() => {
    setStudioForm(state.platformConfig);
  }, [state.platformConfig]);

  const getBearerHeaders = useCallback((): Record<string, string> => authHeaders(), []);

  const loadAccountAndUsers = useCallback(async () => {
    const hdrs = getBearerHeaders();
    if (!hdrs.Authorization) {
      setMeData(null);
      return;
    }
    try {
      const meRes = await fetch("/api/v1/auth/me", { headers: hdrs });
      const meJson = await meRes.json().catch(() => ({}));
      if (!meRes.ok || meJson.authenticated === false) {
        setMeData(null);
        if (meJson.authenticated === false && getAuthTokenKind() === "session") {
          clearAuthToken();
        }
        if (getAuthTokenKind() === "session") return;
      } else {
        setMeData(meJson);
        if (!ADMIN_ROLES.includes(String(meJson.platform_role || ""))) {
          setAdminGateNotice(
            tr(
              lang,
              "هذا الحساب لا يملك صلاحية إدارة المنصة.",
              "This account does not have platform administrator access."
            )
          );
          setAdminLocked(true);
          return;
        }
      }
      const [usersRes, sessRes] = await Promise.all([
        fetch("/api/v1/admin/users", { headers: hdrs }),
        fetch("/api/v1/admin/global-sessions", { headers: hdrs }),
      ]);
      if (usersRes.ok) {
        const uJson = await usersRes.json().catch(() => []);
        if (Array.isArray(uJson)) setAdminUsers(uJson);
      }
      if (sessRes.ok) {
        const sJson = await sessRes.json().catch(() => ({}));
        if (Array.isArray(sJson?.sessions)) {
          setGlobalSessions(sJson.sessions as GlobalSessionRow[]);
        }
      }
    } catch {
      // offline fallback
    }
  }, [getBearerHeaders, lang, setAdminLocked]);

  useEffect(() => {
    void loadAccountAndUsers();
  }, [authToken, loadAccountAndUsers]);

  const loadSelectedStoreProfile = async (slugToLoad: string) => {
    if (!slugToLoad) return;
    try {
      const res = await fetch(`/api/v1/stores/${encodeURIComponent(slugToLoad)}/profile`);
      if (res.ok) {
        const d = await res.json();
        setStoreProfileForm({
          brand_name_ar: String(d.brand_name_ar || ""),
          brand_name_en: String(d.brand_name_en || ""),
          logo_url: String(d.logo_url || ""),
          city: String(d.city || ""),
          phone: String(d.phone || ""),
          whatsapp: String(d.whatsapp || ""),
          support_email: String(d.support_email || ""),
          working_hours: String(d.working_hours || ""),
          tax_or_cr_number: String(d.tax_or_cr_number || ""),
          custom_domain: String(d.custom_domain || ""),
          subdomain_host: String(d.subdomain_host || `${slugToLoad}.spareparts-ye.online`),
        });
      }
    } catch {
      // ignore
    }
  };

  const handleUserAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAvatarUploadBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/v1/users/me/avatar", {
        method: "POST",
        headers: getBearerHeaders(),
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Avatar upload failed");
      }
      setMeData((current) => (current ? { ...current, avatar_url: data.avatar_url } : current));
    } catch (error) {
      setProcModal({
        open: true,
        status: "error",
        title: tr(lang, "تعذر رفع الصورة الشخصية", "Avatar upload failed"),
        message: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setAvatarUploadBusy(false);
    }
  };

  const handleStoreLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLogoUploadBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(
        `/api/v1/stores/${encodeURIComponent(selectedStoreSlugForProfile)}/logo`,
        {
          method: "POST",
          headers: getBearerHeaders(),
          body,
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "Logo upload failed");
      }
      const logoUrl = String(data.logo_url || "");
      setStoreProfileForm((current) => ({ ...current, logo_url: logoUrl }));
      updateStoreBranding(selectedStoreSlugForProfile, { logoUrl });
    } catch (error) {
      setProcModal({
        open: true,
        status: "error",
        title: tr(lang, "تعذر رفع شعار المتجر", "Store logo upload failed"),
        message: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setLogoUploadBusy(false);
    }
  };

  const handlePasswordLogout = async () => {
    setProcModal({
      open: true,
      status: "loading",
      title: tr(lang, "جاري تسجيل الخروج...", "Signing out..."),
    });
    try {
      await fetch("/api/v1/auth/logout", { method: "POST", headers: getBearerHeaders() });
    } catch {
      // ignore
    }
    clearAuthToken();
    setMeData(null);
    setPanelOpen(false);
    setProcModal({ open: true, status: "success", title: tr(lang, "تم تسجيل الخروج", "Signed out") });
  };

  const handleSaveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meData) return;
    setProcModal({
      open: true,
      status: "loading",
      title: tr(lang, "جاري حفظ الملف الشخصي...", "Saving profile..."),
    });
    try {
      const res = await fetch("/api/v1/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getBearerHeaders() },
        body: JSON.stringify({
          full_name: String(meData.full_name || ""),
          phone: String(meData.phone || ""),
          whatsapp: String(meData.whatsapp || ""),
          city: String(meData.city || ""),
          job_title: String(meData.job_title || ""),
          bio: String(meData.bio || ""),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProcModal({
          open: true,
          status: "error",
          title: tr(lang, "تعذر حفظ الملف الشخصي", "Could not save profile"),
          message: typeof data?.detail === "string" ? data.detail : undefined,
        });
        return;
      }
      setMeData(data);
      setProcModal({
        open: true,
        status: "success",
        title: tr(lang, "تم تحديث الملف الشخصي", "Profile updated"),
      });
    } catch {
      setProcModal({ open: true, status: "error", title: tr(lang, "خطأ في الاتصال", "Network error") });
    }
  };

  const handleCreateAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcModal({
      open: true,
      status: "loading",
      title: tr(lang, "جاري إنشاء حساب المستخدم...", "Creating user account..."),
    });
    try {
      const res = await fetch("/api/v1/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getBearerHeaders() },
        body: JSON.stringify({
          email: newUserEmail.trim(),
          full_name: newUserName.trim(),
          password: newUserPassword,
          platform_role: newUserRole,
          is_active: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProcModal({
          open: true,
          status: "error",
          title: tr(lang, "تعذر إنشاء المستخدم", "Failed to create user"),
          message: typeof data?.detail === "string" ? data.detail : undefined,
        });
        return;
      }
      setNewUserEmail("");
      setNewUserName("");
      setNewUserPassword("");
      await loadAccountAndUsers();
      setProcModal({
        open: true,
        status: "success",
        title: tr(lang, "تم إنشاء المستخدم بنجاح", "User created"),
        message: String(data.email || ""),
      });
    } catch {
      setProcModal({ open: true, status: "error", title: tr(lang, "خطأ في الاتصال", "Network error") });
    }
  };

  const handlePatchPlatformUser = async (
    userId: string,
    patch: { platform_role?: string; is_active?: boolean; new_password?: string }
  ) => {
    try {
      const res = await fetch(`/api/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getBearerHeaders() },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(
          typeof data?.detail === "string" ? data.detail : "تعذر تحديث المستخدم",
          typeof data?.detail === "string" ? data.detail : "Failed to update user"
        );
        return;
      }
      if (patch.new_password) {
        setTempResetPwByUser((prev) => ({ ...prev, [userId]: "" }));
      }
      showToast("تم تحديث صلاحيات/حالة المستخدم بنجاح", "Updated platform user settings");
      await loadAccountAndUsers();
    } catch {
      showToast("تعذر الاتصال بالخادم", "Server unreachable");
    }
  };

  const handleRevokeGlobalSession = async (sessionId: string) => {
    try {
      const res = await fetch(
        `/api/v1/admin/global-sessions/${encodeURIComponent(sessionId)}`,
        {
          method: "DELETE",
          headers: getBearerHeaders(),
        }
      );
      if (res.ok) {
        showToast("تم إنهاء الجلسة عن بُعد بنجاح", "Revoked active session remotely");
        await loadAccountAndUsers();
      }
    } catch {
      // ignore
    }
  };

  const handleSaveStoreProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcModal({
      open: true,
      status: "loading",
      title: tr(lang, "جاري حفظ ملف المتجر...", "Saving store profile..."),
    });
    try {
      const res = await fetch(
        `/api/v1/stores/${encodeURIComponent(selectedStoreSlugForProfile)}/profile`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", ...getBearerHeaders() },
          body: JSON.stringify(storeProfileForm),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProcModal({
          open: true,
          status: "error",
          title: tr(lang, "تعذر حفظ ملف المتجر", "Failed to save store profile"),
          message: typeof data?.detail === "string" ? data.detail : undefined,
        });
        return;
      }
      if (storeProfileForm.brand_name_ar || storeProfileForm.brand_name_en) {
        updateStoreBranding(selectedStoreSlugForProfile, {
          nameAr: storeProfileForm.brand_name_ar || undefined,
          nameEn: storeProfileForm.brand_name_en || undefined,
          phone: storeProfileForm.phone || undefined,
        });
      }
      setProcModal({
        open: true,
        status: "success",
        title: tr(lang, "تم حفظ ملف المتجر والنطاق", "Store profile & domain saved"),
        message: `${selectedStoreSlugForProfile} · ${String(data.subdomain_host || "")}`,
      });
    } catch {
      setProcModal({ open: true, status: "error", title: tr(lang, "خطأ في الاتصال", "Network error") });
    }
  };

  const verifyAdminToken = async (token: string): Promise<string | void> => {
    try {
      const response = await fetch("/api/v1/auth/verify?require_admin=true", {
        headers: { "X-Admin-Token": token },
      });
      if (!response.ok) throw new Error("invalid");
      setAuthToken(token, "api");
      setAdminGateNotice("");
      setAdminLocked(false);
    } catch {
      return tr(
        lang,
        "تعذر التحقق من رمز مدير المنصة.",
        "The Platform Admin token could not be verified."
      );
    }
  };

  const handleAdminCardSignedIn = async (data: LoginSuccessPayload): Promise<string | void> => {
    const user = (data.user || {}) as Record<string, unknown>;
    setMeData(user);
    if (!ADMIN_ROLES.includes(String(user.platform_role || ""))) {
      return tr(
        lang,
        "تم تسجيل الدخول، لكن هذا الحساب لا يملك صلاحية إدارة المنصة.",
        "Signed in, but this account does not have platform administrator access."
      );
    }
    setAdminGateNotice("");
    setAdminLocked(false);
    await loadAccountAndUsers();
  };

  // Create Store Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [slug, setSlug] = useState("hadramout-diesel-parts");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [taglineAr, setTaglineAr] = useState("");
  const [taglineEn, setTaglineEn] = useState("");
  const [cityAr, setCityAr] = useState("المكلا");
  const [cityEn, setCityEn] = useState("Mukalla");
  const [phone, setPhone] = useState("+967 773 880 120");
  const [currency, setCurrency] = useState<Currency>("SAR");
  const [planTier, setPlanTier] = useState<PlanTierId>("pro");
  const [vertical, setVertical] = useState<PartVertical>("industrial_generator_machinery");
  const [mktOptIn, setMktOptIn] = useState<boolean>(true);
  const [storeSearchQuery, setStoreSearchQuery] = useState("");

  // Payment proof review notes
  const [adminReviewNotes, setAdminReviewNotes] = useState<Record<string, string>>({});

  // Merchant registration requests state
  interface MerchantRegistrationItem {
    id: string;
    slug: string;
    name: string;
    brand_name_ar?: string | null;
    brand_name_en?: string | null;
    contact_name: string;
    contact_email?: string | null;
    city?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    default_currency: string;
    plan_tier: string;
    billing_cycle: string;
    payment_method: string;
    marketplace_opt_in: boolean;
    notes?: string | null;
    status: "pending" | "approved" | "rejected" | string;
    review_notes?: string | null;
    provisioned_tenant_id?: string | null;
    created_at?: string;
  }

  const [regRequests, setRegRequests] = useState<MerchantRegistrationItem[]>([]);
  const [regStatusFilter, setRegStatusFilter] = useState<
    "pending" | "approved" | "rejected" | "all"
  >("pending");
  const [regLoading, setRegLoading] = useState(false);
  const [regActionBusyId, setRegActionBusyId] = useState<string | null>(null);
  const [regQueueError, setRegQueueError] = useState("");
  const [regQueueNotice, setRegQueueNotice] = useState("");
  const [regReviewNotes, setRegReviewNotes] = useState<Record<string, string>>({});

  const loadMerchantRegistrations = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;
    setRegLoading(true);
    setRegQueueError("");
    try {
      const qs =
        regStatusFilter === "all" ? "" : `?status_filter=${encodeURIComponent(regStatusFilter)}`;
      const res = await fetch(`/api/v1/admin/merchant-registrations${qs}`, {
        headers: {
          ...getBearerHeaders(),
          "X-API-Key": token,
          "X-Admin-Token": token,
        },
      });
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        setRegQueueError(
          typeof data?.detail === "string"
            ? data.detail
            : tr(
                lang,
                "تعذر تحميل طلبات تسجيل التجار.",
                "Failed to load merchant registration requests."
              )
        );
        return;
      }
      setRegRequests(Array.isArray(data) ? data : []);
    } catch {
      setRegQueueError(
        tr(
          lang,
          "خطأ في الاتصال أثناء جلب طلبات التسجيل.",
          "Network error loading registration requests."
        )
      );
    } finally {
      setRegLoading(false);
    }
  }, [getBearerHeaders, lang, regStatusFilter]);

  useEffect(() => {
    if (!adminLocked && section === "all_stores") {
      void loadMerchantRegistrations();
    }
  }, [adminLocked, section, loadMerchantRegistrations]);

  const handleReviewRegistration = async (id: string, decision: "approve" | "reject") => {
    const token = getAuthToken();
    if (!token) return;
    setRegActionBusyId(id);
    setRegQueueError("");
    setRegQueueNotice("");
    try {
      const res = await fetch(
        `/api/v1/admin/merchant-registrations/${encodeURIComponent(id)}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getBearerHeaders(),
            "X-API-Key": token,
            "X-Admin-Token": token,
          },
          body: JSON.stringify({
            decision,
            review_notes:
              (regReviewNotes[id] || "").trim() ||
              (decision === "approve"
                ? tr(lang, "تمت الموافقة وتفعيل المتجر", "Approved and provisioned store")
                : tr(lang, "تم رفض الطلب", "Rejected registration request")),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRegQueueError(
          typeof data?.detail === "string"
            ? data.detail
            : tr(lang, "تعذر مراجعة طلب التسجيل.", "Failed to review registration request.")
        );
        return;
      }
      setRegQueueNotice(
        decision === "approve"
          ? tr(
              lang,
              `تم اعتماد المتجر (${data.slug}) وتجهيز المستودع الرئيسي.`,
              `Approved store (${data.slug}) and provisioned main warehouse.`
            )
          : tr(
              lang,
              `تم رفض طلب المتجر (${data.slug}).`,
              `Rejected registration request (${data.slug}).`
            )
      );
      await loadMerchantRegistrations();
    } catch {
      setRegQueueError(
        tr(lang, "خطأ في الاتصال أثناء مراجعة الطلب.", "Network error during review.")
      );
    } finally {
      setRegActionBusyId(null);
    }
  };

  // Audit Log filter
  const [auditScopeFilter, setAuditScopeFilter] = useState<"all" | "platform" | "store">("all");
  const [auditQuery, setAuditQuery] = useState("");

  const saasPaymentProofs = useMemo(
    () => state.paymentProofs.filter((p) => p.scope === "store_subscription"),
    [state.paymentProofs]
  );

  const pendingSaasProofs = useMemo(
    () => saasPaymentProofs.filter((p) => p.status === "pending"),
    [saasPaymentProofs]
  );

  const pendingOpsApprovalsCount = useMemo(
    () => state.operationalApprovals.filter((a) => a.status === "pending_approval").length,
    [state.operationalApprovals]
  );

  const totalInventoryValuationYer = useMemo(() => {
    let sum = 0;
    for (const b of state.stockBuckets) {
      const p = state.parts.find((x) => x.id === b.partId);
      if (!p) continue;
      const cost = p.unitCost || p.unitPrice * 0.72;
      const fx = p.currency === "USD" ? 535 : p.currency === "SAR" ? 142 : 1;
      sum += b.onHand * cost * fx;
    }
    return Math.round(sum);
  }, [state.parts, state.stockBuckets]);

  const filteredStores = useMemo(() => {
    const q = storeSearchQuery.trim().toLowerCase();
    if (!q) return state.stores;
    return state.stores.filter(
      (s) =>
        s.slug.toLowerCase().includes(q) ||
        s.nameAr.toLowerCase().includes(q) ||
        s.nameEn.toLowerCase().includes(q) ||
        s.cityAr.toLowerCase().includes(q) ||
        s.cityEn.toLowerCase().includes(q)
    );
  }, [state.stores, storeSearchQuery]);

  const filteredUsers = useMemo(() => {
    const q = usersSearch.trim().toLowerCase();
    if (!q) return adminUsers;
    return adminUsers.filter(
      (u) =>
        String(u.email || "").toLowerCase().includes(q) ||
        String(u.full_name || "").toLowerCase().includes(q) ||
        String(u.platform_role || "").toLowerCase().includes(q)
    );
  }, [adminUsers, usersSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return state.auditLogs.filter((log) => {
      if (auditScopeFilter !== "all" && log.scope !== auditScopeFilter) return false;
      if (!q) return true;
      return (
        log.actor.toLowerCase().includes(q) ||
        log.actionAr.toLowerCase().includes(q) ||
        log.actionEn.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        (log.storeSlug && log.storeSlug.toLowerCase().includes(q))
      );
    });
  }, [state.auditLogs, auditScopeFilter, auditQuery]);

  // Standardized Auth Gate
  if (adminLocked || !authToken) {
    const canContinue =
      !!authToken &&
      (getAuthTokenKind() === "api" || ADMIN_ROLES.includes(String(meData?.platform_role || "")));
    return (
      <AuthSignInCard
        lang={lang}
        eyebrow={tr(
          lang,
          "بوابة مشغلي المنصة المركزية — SPMP Super-Admin",
          "SPMP Next-Gen Platform Super-Admin Console"
        )}
        title={tr(lang, "تسجيل دخول إدارة المنصة", "Platform Super-Admin Sign In")}
        subtitle={tr(
          lang,
          "مركز قيادة موحد لإدارة المتاجر والمستخدمين واستوديو الصفحة الرئيسية والاعتمادات التشغيلية والمزامنة.",
          "Unified command plane for Stores Fleet, Users & Sessions, Landing Page Studio, Operational Approvals, and Offline Sync."
        )}
        notice={adminGateNotice || undefined}
        onSignedIn={handleAdminCardSignedIn}
        onApiToken={verifyAdminToken}
        existingSession={
          canContinue
            ? {
                label: String(
                  meData?.full_name || meData?.email || tr(lang, "رمز مشغل المنصة", "Operator Token")
                ),
                onContinue: () => setAdminLocked(false),
                onSignOut: () => void handlePasswordLogout(),
              }
            : undefined
        }
      />
    );
  }

  const buildNewStorePayload = () => ({
    slug: slug.trim(),
    nameAr: nameAr.trim(),
    nameEn: (nameEn || nameAr).trim(),
    taglineAr: taglineAr || "متجر قطع غيار معتمد على منصة SPMP",
    taglineEn: taglineEn || "Verified spare parts store on SPMP",
    cityAr,
    cityEn,
    phone,
    defaultCurrency: currency,
    planTier,
    primaryVertical: vertical,
    marketplaceOptIn: mktOptIn,
  });

  const handleCreateStoreDirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug.trim() || !nameAr.trim()) return;
    const ok = createStore(buildNewStorePayload());
    if (ok) {
      setCreateModalOpen(false);
      setNameAr("");
      setNameEn("");
      setTaglineAr("");
      setTaglineEn("");
    }
  };

  const handleSaveNewStoreDraft = () => {
    if (!nameAr.trim()) return;
    saveOperationalDraft({
      scope: "platform",
      module: "platform_stores",
      formKey: "provision_store_modal",
      titleAr: `مسودة تأسيس متجر: ${nameAr}`,
      titleEn: `Store Provisioning Draft: ${nameEn || slug}`,
      summary: `${slug} · ${planTier.toUpperCase()} · ${currency}`,
      formData: buildNewStorePayload(),
    });
    setCreateModalOpen(false);
  };

  const handleSubmitNewStoreForApproval = () => {
    if (!slug.trim() || !nameAr.trim()) return;
    submitOperationalApproval({
      scope: "platform",
      module: "platform_stores",
      titleAr: `اعتماد تأسيس متجر جديد: ${nameAr} (${slug})`,
      titleEn: `Approve New Store Provisioning: ${nameEn || nameAr} (${slug})`,
      impactSummary: `Subdomain: ${slug}.spareparts-ye.online · Plan: ${planTier.toUpperCase()} · Currency: ${currency}`,
      actionType: "create_store",
      actionPayload: buildNewStorePayload(),
    });
    setCreateModalOpen(false);
    setSection("approvals_drafts");
  };

  const handlePublishLandingStudio = async () => {
    updatePlatformStudioConfig(studioForm);
    setAccentTheme(studioForm.defaultAccentTheme);
    setGlowIntensity(studioForm.defaultGlowIntensity);
    try {
      await fetch("/api/v1/platform/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getBearerHeaders() },
        body: JSON.stringify(studioForm),
      });
    } catch {
      // local IndexedDB state already updated
    }
    showToast(
      "تم نشر إعدادات استوديو واجهة المنصة والسمات مباشرة",
      "Published Platform Landing Studio & theme settings live"
    );
  };

  const handleSaveLandingStudioDraft = () => {
    saveOperationalDraft({
      scope: "platform",
      module: "landing_studio",
      formKey: "platform_landing_studio",
      titleAr: `مسودة تحديث استوديو الواجهة العامة (${studioForm.platformBrandAr})`,
      titleEn: `Landing Studio Draft (${studioForm.platformBrandEn})`,
      summary: `Accent: ${studioForm.defaultAccentTheme} · Kuraimi: ${studioForm.kuraimiAccount}`,
      formData: studioForm as unknown as Record<string, unknown>,
    });
  };

  const handleSubmitLandingStudioApproval = () => {
    submitOperationalApproval({
      scope: "platform",
      module: "landing_studio",
      titleAr: "اعتماد تحديث نصوص وإعدادات استوديو الواجهة العامة للمنصة",
      titleEn: "Approve Platform Landing Page Studio & Settlement Config Update",
      impactSummary: `${studioForm.heroTitleAr.slice(0, 60)}... · Theme: ${studioForm.defaultAccentTheme}`,
      actionType: "update_landing_studio",
      actionPayload: studioForm as unknown as Record<string, unknown>,
    });
    setSection("approvals_drafts");
  };

  const navItems: Array<{
    id: AdminSectionId;
    labelAr: string;
    labelEn: string;
    count?: number;
    icon: React.ReactNode;
  }> = [
    {
      id: "platform_overview",
      labelAr: "مركز القيادة والمؤشرات",
      labelEn: "Executive Command",
      icon: <LayoutGrid className="w-4 h-4 shrink-0" />,
    },
    {
      id: "all_stores",
      labelAr: "أسطول المتاجر والتأسيس",
      labelEn: "Stores Fleet & Provisioning",
      count: state.stores.length,
      icon: <Building2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: "platform_users",
      labelAr: "المستخدمون والجلسات النشطة",
      labelEn: "Users & Global Sessions",
      count: adminUsers.length || undefined,
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
    {
      id: "landing_studio",
      labelAr: "استوديو واجهة المنصة والسمات",
      labelEn: "Landing Studio & Themes",
      icon: <Palette className="w-4 h-4 shrink-0" />,
    },
    {
      id: "plans_quotas",
      labelAr: "باقات SaaS والحصص (3 عملات)",
      labelEn: "SaaS Plans & Quotas",
      count: state.plans.length,
      icon: <Sliders className="w-4 h-4 shrink-0" />,
    },
    {
      id: "approvals_drafts",
      labelAr: "الاعتمادات التشغيلية والمسودات",
      labelEn: "Approvals, Drafts & Proofs",
      count: pendingOpsApprovalsCount + pendingSaasProofs.length || undefined,
      icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
    },
    {
      id: "geo_maps",
      labelAr: "الخريطة الجغرافية ومسارات التوريد",
      labelEn: "Google Maps Logistics",
      icon: <Compass className="w-4 h-4 shrink-0" />,
    },
    {
      id: "offline_native_arch",
      labelAr: "العمل أوفلاين وحزم APK / EXE",
      labelEn: "Offline DB, Sync & APK/EXE",
      count: localDbTelemetry.queuedCount || undefined,
      icon: <Database className="w-4 h-4 shrink-0" />,
    },
    {
      id: "audit_log",
      labelAr: "سجل الحوكمة والتدقيق",
      labelEn: "Governance Audit Trail",
      count: state.auditLogs.length,
      icon: <FileText className="w-4 h-4 shrink-0" />,
    },
  ];

  const activeNav = navItems.find((n) => n.id === section) || navItems[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#071410] text-slate-900 dark:text-emerald-50 flex">
      {/* Next-Gen Super-Admin Sidebar */}
      {sidebarVisible && (
        <aside className="w-68 border-e border-slate-200 dark:border-[#18332a] bg-white dark:bg-[#0a1a15] p-4 flex flex-col justify-between shrink-0">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200 dark:border-[#18332a] space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{tr(lang, "إدارة المنصة المركزية", "Super-Admin Command Plane")}</span>
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-emerald-50 truncate">
                {tr(
                  lang,
                  state.platformConfig.platformBrandAr,
                  state.platformConfig.platformBrandEn
                )}
              </p>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? "bg-slate-900 text-white dark:bg-emerald-600"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#112820]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      {item.icon}
                      <span className="truncate">{tr(lang, item.labelAr, item.labelEn)}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="font-mono text-[11px] tabular-nums opacity-85 shrink-0">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#18332a] text-xs space-y-2">
            <button
              type="button"
              onClick={() => navigateTo("marketplace")}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-[#214237] hover:border-emerald-600 text-slate-700 dark:text-slate-200 font-medium text-start transition-colors"
            >
              {tr(lang, "فتح سوق قطع الغيار الموحد", "Open Unified Marketplace")}
            </button>
            <button
              type="button"
              onClick={() => navigateTo("landing")}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-[#214237] hover:border-emerald-600 text-slate-700 dark:text-slate-200 font-medium text-start transition-colors"
            >
              {tr(lang, "معاينة الواجهة العامة للمنصة (/)", "Preview Live Landing Page (/)")}
            </button>
          </div>
        </aside>
      )}

      {/* Main Super-Admin Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Header */}
        <header className="border-b border-slate-200 dark:border-[#18332a] bg-white dark:bg-[#0a1a15] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
            <button
              type="button"
              onClick={() => setSidebarVisible((v) => !v)}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#0e221c]"
              title={tr(lang, "إظهار/إخفاء القائمة", "Toggle Sidebar")}
            >
              <Menu className="w-3.5 h-3.5" />
            </button>
            <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {tr(lang, "إدارة المنصة", "Super-Admin")}
            </span>
            <span className="hidden sm:inline text-slate-400">/</span>
            <span className="font-bold text-slate-900 dark:text-emerald-50 truncate">
              {tr(lang, activeNav.labelAr, activeNav.labelEn)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <select
              value={section}
              onChange={(e) => setSection(e.target.value as AdminSectionId)}
              className="md:hidden max-w-40 px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#0e221c]"
            >
              {navItems.map((n) => (
                <option key={n.id} value={n.id}>
                  {tr(lang, n.labelAr, n.labelEn)}
                </option>
              ))}
            </select>

            <HeaderStandaloneAndThemeControls />

            {meData && (
              <button
                type="button"
                onClick={() => {
                  setPanelTab("user_profile");
                  setPanelOpen(true);
                  void loadAccountAndUsers();
                }}
                className="inline-flex items-center gap-2 max-w-44 shrink-0 rounded-lg border border-slate-300 dark:border-[#214237] px-2 py-1 text-xs font-semibold"
              >
                <UserAvatar
                  name={String(meData.full_name || meData.email || "Admin")}
                  imageUrl={String(meData.avatar_url || "") || undefined}
                  className="w-6 h-6 shrink-0"
                />
                <span className="hidden lg:inline truncate">
                  {String(meData.full_name || meData.email || "")}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setPanelTab("store_profile");
                setPanelOpen(true);
                void loadSelectedStoreProfile(selectedStoreSlugForProfile);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold whitespace-nowrap shrink-0"
            >
              <UserRoundCog className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {tr(lang, "هوية المتاجر والملف", "Store Branding & Profile")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              title={tr(lang, "تبديل المظهر", "Toggle Light/Dark")}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#0e221c] shrink-0"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#0e221c] text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === "ar" ? "EN" : "ع"}</span>
            </button>

            <button
              type="button"
              onClick={resetSampleData}
              title={tr(lang, "استعادة البيانات النموذجية", "Reset Platform Sample Data")}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#0e221c] shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setAdminLocked(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{tr(lang, "قفل", "Lock")}</span>
            </button>
          </div>
        </header>

        {(adminJobs.activeJob || adminJobs.jobError) && (
          <section
            data-testid="spmp-platform-admin-live-panel"
            className="mx-4 sm:mx-6 mt-3 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-3 space-y-1.5"
          >
            <div className="text-xs font-semibold">Async Fleet Provisioning &amp; Migration Job</div>
            {adminJobs.activeJob && (
              <div className="text-xs font-mono tabular-nums">
                Job <bdi dir="ltr">{adminJobs.activeJob.jobId}</bdi>:{" "}
                <strong>{adminJobs.activeJob.status}</strong> ({adminJobs.activeJob.progressPct ?? 0}
                %)
              </div>
            )}
            {adminJobs.jobError && <div className="text-xs text-rose-600">{adminJobs.jobError}</div>}
          </section>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-[1400px] w-full mx-auto min-w-0">
          {/* ================================================================
              1. EXECUTIVE PLATFORM OVERVIEW
             ================================================================ */}
          {section === "platform_overview" && (
            <section className="space-y-6">
              <UniversalFormOpsBar
                scope="platform"
                module="platform_stores"
                formKey="super_admin_executive_overview"
                titleAr="التقرير التنفيذي الموحد لمنصة قطع الغيار والمستودعات (SPMP)"
                titleEn="SPMP Executive Platform & Multi-Store Fleet Report"
              />

              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
                <div className="spmp-card p-4 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(lang, "المتاجر المسجلة", "Provisioned Stores")}
                  </p>
                  <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                    {state.stores.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {state.stores.filter((s) => s.isActive).length}{" "}
                    {tr(lang, "نشطة", "active")}
                  </p>
                </div>

                <div className="spmp-card p-4 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(lang, "الأصناف المفهرسة OEM", "Indexed OEM SKUs")}
                  </p>
                  <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                    {state.parts.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {state.warehouses.length} {tr(lang, "مستودعات", "warehouses")}
                  </p>
                </div>

                <div className="spmp-card p-4 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(lang, "تقييم المخزون الإجمالي", "Fleet Stock Valuation")}
                  </p>
                  <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                    {formatMoney(totalInventoryValuationYer, "YER")}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {tr(lang, "معادل بالريال", "YER equivalent")}
                  </p>
                </div>

                <div className="spmp-card p-4 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(lang, "الاعتمادات التشغيلية", "Pending Approvals")}
                  </p>
                  <p className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                    {pendingOpsApprovalsCount + pendingSaasProofs.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {state.operationalDrafts.length} {tr(lang, "مسودات محفوظة", "saved drafts")}
                  </p>
                </div>

                <div className="spmp-card p-4 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(lang, "المستخدمون والجلسات", "Users & Sessions")}
                  </p>
                  <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                    {adminUsers.length || state.stores.length + 2}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {globalSessions.length} {tr(lang, "جلسة حية", "live sessions")}
                  </p>
                </div>

                <div className="spmp-card p-4 rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(lang, "قاعدة البيانات المحلية", "Local IndexedDB")}
                  </p>
                  <p className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                    v{localDbTelemetry.serverVectorClock}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {localDbTelemetry.effectiveOnline
                      ? tr(lang, "متصل ومزامن", "Online & Synced")
                      : tr(lang, "وضع أوفلاين", "Offline Queue")}
                  </p>
                </div>
              </div>

              {/* Quick Command Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSection("landing_studio")}
                  className="spmp-card spmp-cycle-always rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-4 text-start space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {tr(lang, "استوديو الصفحة الرئيسية والسمات", "Landing Page Studio & Themes")}
                    </span>
                    <Palette className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    {tr(
                      lang,
                      "تحكم مباشر بنصوص الواجهة، حسابات التسوية، والألوان وإضاءة الحواف.",
                      "Edit live landing copy, settlement accounts, accent palette, and glow cycle."
                    )}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("platform_users")}
                  className="spmp-card rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-4 text-start space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {tr(lang, "مركز المستخدمين والجلسات", "Platform Users & Sessions CP")}
                    </span>
                    <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    {tr(
                      lang,
                      "إدارة الأدوار، تجميد الحسابات، إعادة تعيين كلمات المرور، وإنهاء الجلسات.",
                      "Manage platform roles, suspend accounts, reset passwords, and revoke sessions."
                    )}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("approvals_drafts")}
                  className="spmp-card rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-4 text-start space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {tr(lang, "طابور الاعتمادات والمسودات", "Approvals & Drafts Engine")}
                    </span>
                    <ClipboardCheck className="w-4 h-4 text-amber-500" />
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    {tr(
                      lang,
                      "مراجعة واعتماد أو إرجاع العمليات الحساسة وإشعارات سداد الاشتراكات.",
                      "Approve, return to draft, or reject platform & store maker-checker operations."
                    )}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("geo_maps")}
                  className="spmp-card rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-4 text-start space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {tr(lang, "خريطة المستودعات والتوريد", "Google Maps Fleet & Routes")}
                    </span>
                    <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    {tr(
                      lang,
                      "استعراض مراكز قطع الغيار والمستودعات وحساب مسارات التوصيل بين المدن.",
                      "Search regional spare-parts hubs and compute live driving routes & ETAs."
                    )}
                  </p>
                </button>
              </div>

              {/* Stores Fleet Health Table + Recent Audit Feed */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 spmp-card rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-emerald-50">
                      {tr(lang, "حالة أسطول المتاجر والباقات", "Stores Fleet & Subscription Health")}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection("all_stores")}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {tr(lang, "إدارة جميع المتاجر", "Manage All Stores")}
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#1c382f] text-slate-500">
                          <th className="py-2 text-start">{tr(lang, "المتجر", "Store")}</th>
                          <th className="py-2 text-start">{tr(lang, "المدينة", "City")}</th>
                          <th className="py-2 text-start">{tr(lang, "الباقة", "Plan")}</th>
                          <th className="py-2 text-end">{tr(lang, "الأصناف", "SKUs")}</th>
                          <th className="py-2 text-end">{tr(lang, "الحالة", "Status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1c382f]">
                        {state.stores.map((st) => {
                          const skuCount = state.parts.filter((p) => p.storeSlug === st.slug).length;
                          return (
                            <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0e221c]">
                              <td className="py-2.5 font-semibold text-slate-900 dark:text-white">
                                {tr(lang, st.nameAr, st.nameEn)}
                                <span className="block font-mono text-[11px] text-slate-500">
                                  {st.slug}
                                </span>
                              </td>
                              <td className="py-2.5">{tr(lang, st.cityAr, st.cityEn)}</td>
                              <td className="py-2.5 font-mono uppercase">
                                {st.planTier} · {st.defaultCurrency}
                              </td>
                              <td className="py-2.5 text-end font-mono tabular-nums">{skuCount}</td>
                              <td className="py-2.5 text-end font-semibold">
                                <span
                                  className={
                                    st.isActive
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }
                                >
                                  {st.isActive
                                    ? tr(lang, "نشط", "Active")
                                    : tr(lang, "موقوف", "Suspended")}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 spmp-card rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-emerald-50">
                      {tr(lang, "آخر أحداث حوكمة المنصة", "Recent Governance Events")}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection("audit_log")}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {tr(lang, "السجل الكامل", "Full Audit Log")}
                    </button>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-[#1c382f] border border-slate-200 dark:border-[#1c382f] rounded-xl text-xs">
                    {state.auditLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="p-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>{log.scope.toUpperCase()}</span>
                          <span>{log.timestamp}</span>
                        </div>
                        <p className="font-semibold text-slate-800 dark:text-emerald-50">
                          {tr(lang, log.actionAr, log.actionEn)}
                        </p>
                        <p className="text-slate-500">
                          {log.actor} · {log.target}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ================================================================
              2. ALL STORES FLEET & PROVISIONING
             ================================================================ */}
          {section === "all_stores" && (
            <section className="spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 sm:p-6 space-y-5">
              <UniversalFormOpsBar
                enableDraftsAndApprovals
                scope="platform"
                module="platform_stores"
                formKey="platform_stores_fleet_registry"
                titleAr="سجل أسطول المتاجر المعزولة والباقات والنطاقات الفرعية"
                titleEn="SPMP Isolated Stores Fleet, Plans & Subdomains Registry"
              />

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 dark:text-emerald-50">
                    {tr(lang, "إدارة جميع المتاجر على منصة SPMP", "All Provisioned Stores on SPMP")}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr(
                      lang,
                      "إنشاء متاجر جديدة، تعديل الباقات والعملات، ضبط النطاقات الفرعية، أو تعليق/تفعيل المتجر.",
                      "Provision new stores, edit plans & currencies, configure subdomains, or toggle active status."
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={storeSearchQuery}
                    onChange={(e) => setStoreSearchQuery(e.target.value)}
                    placeholder={tr(lang, "بحث باسم المتجر أو المعرّف...", "Search store or slug...")}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{tr(lang, "تأسيس متجر جديد", "Provision New Store")}</span>
                  </button>
                </div>
              </div>

              {/* Merchant Registration Queue */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1c382f] bg-slate-50/70 dark:bg-[#081511] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-emerald-50">
                      {tr(
                        lang,
                        "طلبات تسجيل التجار والمتاجر الجديدة",
                        "Merchant Registration Applications Queue"
                      )}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tr(
                        lang,
                        "مراجعة طلبات المتاجر المقدمة واعتمادها لتوليد المتجر والهوية والمستودع الرئيسي.",
                        "Review incoming merchant applications and approve to provision tenant & WH-MAIN."
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(["pending", "approved", "rejected", "all"] as const).map((stFilter) => (
                      <button
                        key={stFilter}
                        type="button"
                        onClick={() => setRegStatusFilter(stFilter)}
                        className={`px-2.5 py-1 rounded-lg font-semibold border whitespace-nowrap ${
                          regStatusFilter === stFilter
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white dark:bg-[#0e221c] border-slate-300 dark:border-[#214237]"
                        }`}
                      >
                        {stFilter === "pending"
                          ? tr(lang, "قيد المراجعة", "Pending")
                          : stFilter === "approved"
                            ? tr(lang, "معتمد", "Approved")
                            : stFilter === "rejected"
                              ? tr(lang, "مرفوض", "Rejected")
                              : tr(lang, "الكل", "All")}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void loadMerchantRegistrations()}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#214237] bg-white dark:bg-[#0e221c] font-semibold"
                    >
                      {tr(lang, "تحديث", "Refresh")}
                    </button>
                  </div>
                </div>

                {regQueueError && <p className="text-xs text-rose-600">{regQueueError}</p>}
                {regQueueNotice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                    {regQueueNotice}
                  </p>
                )}

                {regLoading ? (
                  <p className="text-xs text-slate-500">
                    {tr(lang, "جارٍ تحميل الطلبات...", "Loading requests...")}
                  </p>
                ) : regRequests.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tr(
                      lang,
                      "لا توجد طلبات تسجيل ضمن هذا التصنيف.",
                      "No registration requests in this filter."
                    )}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-[#1c382f] rounded-xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] text-xs">
                    {regRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {req.brand_name_ar || req.name}{" "}
                            <span className="font-mono text-slate-500">({req.slug})</span>
                          </p>
                          <p className="text-slate-500">
                            {req.contact_name} · {req.phone || req.contact_email || "—"} ·{" "}
                            <span className="font-mono uppercase">
                              {req.plan_tier} ({req.default_currency})
                            </span>
                          </p>
                        </div>
                        {req.status === "pending" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={regReviewNotes[req.id] || ""}
                              onChange={(e) =>
                                setRegReviewNotes((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              placeholder={tr(lang, "ملاحظة المراجعة...", "Review note...")}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                            />
                            <button
                              type="button"
                              disabled={regActionBusyId === req.id}
                              onClick={() => void handleReviewRegistration(req.id, "approve")}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                            >
                              {tr(lang, "اعتماد وتفعيل", "Approve")}
                            </button>
                            <button
                              type="button"
                              disabled={regActionBusyId === req.id}
                              onClick={() => void handleReviewRegistration(req.id, "reject")}
                              className="px-3 py-1.5 rounded-lg border border-rose-400 text-rose-600 font-bold"
                            >
                              {tr(lang, "رفض", "Reject")}
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono font-bold uppercase">{req.status}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Provisioned Stores Fleet Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1c382f]">
                <table className="w-full text-xs text-start">
                  <thead className="bg-slate-50 dark:bg-[#081511] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-[#1c382f]">
                    <tr>
                      <th className="px-3.5 py-3 text-start">{tr(lang, "المتجر والمعرّف", "Store & Slug")}</th>
                      <th className="px-3.5 py-3 text-start">{tr(lang, "القطاع والمدينة", "Vertical & City")}</th>
                      <th className="px-3.5 py-3 text-start">{tr(lang, "الباقة والعملة", "Plan & Currency")}</th>
                      <th className="px-3.5 py-3 text-center">{tr(lang, "السوق الموحد", "Marketplace")}</th>
                      <th className="px-3.5 py-3 text-end">{tr(lang, "الأصناف", "SKUs")}</th>
                      <th className="px-3.5 py-3 text-center">{tr(lang, "الحالة", "Status")}</th>
                      <th className="px-3.5 py-3 text-end">{tr(lang, "إجراءات التحكم", "Platform Controls")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1c382f]">
                    {filteredStores.map((st) => {
                      const skuCount = state.parts.filter((p) => p.storeSlug === st.slug).length;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0e221c]">
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2.5">
                              <StoreLogo
                                name={tr(lang, st.nameAr, st.nameEn)}
                                imageUrl={st.logoUrl}
                                className="w-8 h-8 shrink-0"
                              />
                              <div>
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {tr(lang, st.nameAr, st.nameEn)}
                                </p>
                                <p className="font-mono text-[11px] text-slate-500" dir="ltr">
                                  {st.slug}.spareparts-ye.online
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-medium">{labelVertical(lang, st.primaryVertical)}</p>
                            <p className="text-[11px] text-slate-500">
                              {tr(lang, st.cityAr, st.cityEn)} · <bdi dir="ltr">{st.phone}</bdi>
                            </p>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-1.5">
                              <select
                                value={st.planTier}
                                onChange={(e) =>
                                  updateStoreBranding(st.slug, {
                                    planTier: e.target.value as PlanTierId,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-[#214237] bg-white dark:bg-[#091813] font-mono uppercase text-[11px]"
                              >
                                <option value="starter">STARTER</option>
                                <option value="pro">PRO</option>
                                <option value="enterprise">ENTERPRISE</option>
                              </select>
                              <select
                                value={st.defaultCurrency}
                                onChange={(e) =>
                                  updateStoreBranding(st.slug, {
                                    defaultCurrency: e.target.value as Currency,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-[#214237] bg-white dark:bg-[#091813] font-mono text-[11px]"
                              >
                                <option value="YER">YER</option>
                                <option value="SAR">SAR</option>
                                <option value="USD">USD</option>
                              </select>
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={st.marketplaceOptIn}
                              onChange={(e) =>
                                updateStoreBranding(st.slug, {
                                  marketplaceOptIn: e.target.checked,
                                })
                              }
                              className="accent-emerald-600 w-4 h-4 cursor-pointer"
                            />
                          </td>
                          <td className="px-3.5 py-3 text-end font-mono font-bold tabular-nums">
                            {skuCount}
                          </td>
                          <td className="px-3.5 py-3 text-center font-semibold">
                            <span
                              className={
                                st.isActive
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }
                            >
                              {st.isActive
                                ? tr(lang, "نشط", "Active")
                                : tr(lang, "موقوف", "Suspended")}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-end">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStoreSlugForProfile(st.slug);
                                  setPanelTab("store_profile");
                                  setPanelOpen(true);
                                  void loadSelectedStoreProfile(st.slug);
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#214237] hover:border-emerald-500 font-semibold whitespace-nowrap"
                              >
                                {tr(lang, "الهوية والنطاق", "Branding")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveStoreSlug(st.slug);
                                  navigateTo("hub", st.slug);
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#214237] hover:border-emerald-500 font-semibold whitespace-nowrap"
                              >
                                {tr(lang, "بوابة المتجر", "Store Hub")}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleStoreActive(st.slug)}
                                className={`px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap ${
                                  st.isActive
                                    ? "border-rose-400/70 text-rose-600 dark:text-rose-400"
                                    : "border-emerald-500 text-emerald-700 dark:text-emerald-300"
                                }`}
                              >
                                {st.isActive
                                  ? tr(lang, "تعليق", "Suspend")
                                  : tr(lang, "تفعيل", "Activate")}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ================================================================
              3. PLATFORM USERS & GLOBAL SESSIONS CONTROL PANEL
             ================================================================ */}
          {section === "platform_users" && (
            <section className="space-y-5">
              <UniversalFormOpsBar
                enableDraftsAndApprovals
                scope="platform"
                module="platform_users"
                formKey="platform_users_and_sessions"
                titleAr="سجل مستخدمي المنصة والأدوار والجلسات النشطة"
                titleEn="Platform Users, Roles & Active Global Sessions Register"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Create Platform User Form */}
                <form
                  onSubmit={handleCreateAdminUser}
                  className="lg:col-span-4 spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-3 text-xs"
                >
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-emerald-600" />
                    <span>{tr(lang, "إنشاء مستخدم جديد على المنصة", "Create Platform User")}</span>
                  </h2>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr(lang, "الاسم الكامل", "Full Name")}
                    </label>
                    <input
                      type="text"
                      required
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder={tr(lang, "م. سالم العولقي", "Eng. Salem Al-Awlaqi")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr(lang, "البريد الإلكتروني", "Email Address")}
                    </label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="operator@spareparts-ye.online"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr(lang, "كلمة المرور الأولية", "Initial Password")}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="********"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr(lang, "الدور والصلاحية", "Platform Role")}
                    </label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                    >
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                      <option value="PLATFORM_ADMIN">PLATFORM_ADMIN</option>
                      <option value="OPS_SUPPORT">OPS_SUPPORT</option>
                      <option value="MERCHANT">MERCHANT</option>
                      <option value="STORE_USER">STORE_USER</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    {tr(lang, "إضافة وتفعيل المستخدم", "Create & Activate User")}
                  </button>
                </form>

                {/* Users Management Table */}
                <div className="lg:col-span-8 spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      {tr(lang, "إدارة الحسابات والأدوار وكلمات المرور", "Platform Accounts & Role Matrix")}
                    </h2>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={usersSearch}
                        onChange={(e) => setUsersSearch(e.target.value)}
                        placeholder={tr(lang, "بحث بالاسم أو البريد...", "Filter users...")}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                      />
                      <button
                        type="button"
                        onClick={() => void loadAccountAndUsers()}
                        className="p-2 rounded-xl border border-slate-300 dark:border-[#214237]"
                        title={tr(lang, "تحديث", "Refresh")}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1c382f]">
                    <table className="w-full text-start">
                      <thead className="bg-slate-50 dark:bg-[#081511] border-b border-slate-200 dark:border-[#1c382f]">
                        <tr>
                          <th className="px-3 py-2.5 text-start">{tr(lang, "المستخدم", "User")}</th>
                          <th className="px-3 py-2.5 text-start">{tr(lang, "الدور", "Role")}</th>
                          <th className="px-3 py-2.5 text-center">{tr(lang, "الحالة", "Status")}</th>
                          <th className="px-3 py-2.5 text-end">{tr(lang, "إعادة تعيين كلمة المرور / التحكم", "Password Reset & Actions")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1c382f]">
                        {filteredUsers.map((u) => {
                          const uid = String(u.user_id || u.email);
                          const isActive = u.is_active !== false;
                          return (
                            <tr key={uid}>
                              <td className="px-3 py-2.5">
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {String(u.full_name || "—")}
                                </p>
                                <p className="font-mono text-[11px] text-slate-500" dir="ltr">
                                  {String(u.email || "")}
                                </p>
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  value={String(u.platform_role || "STORE_USER")}
                                  onChange={(e) =>
                                    void handlePatchPlatformUser(uid, {
                                      platform_role: e.target.value,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-300 dark:border-[#214237] bg-white dark:bg-[#091813] font-mono text-[11px]"
                                >
                                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                                  <option value="PLATFORM_ADMIN">PLATFORM_ADMIN</option>
                                  <option value="OPS_SUPPORT">OPS_SUPPORT</option>
                                  <option value="MERCHANT">MERCHANT</option>
                                  <option value="STORE_USER">STORE_USER</option>
                                </select>
                              </td>
                              <td className="px-3 py-2.5 text-center font-semibold">
                                <span
                                  className={
                                    isActive
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }
                                >
                                  {isActive
                                    ? tr(lang, "نشط", "Active")
                                    : tr(lang, "موقوف", "Suspended")}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-end">
                                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                  <input
                                    type="password"
                                    value={tempResetPwByUser[uid] || ""}
                                    onChange={(e) =>
                                      setTempResetPwByUser((prev) => ({
                                        ...prev,
                                        [uid]: e.target.value,
                                      }))
                                    }
                                    placeholder={tr(lang, "كلمة مرور جديدة...", "New password...")}
                                    className="w-28 px-2 py-1 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                                  />
                                  <button
                                    type="button"
                                    disabled={(tempResetPwByUser[uid] || "").length < 6}
                                    onClick={() =>
                                      void handlePatchPlatformUser(uid, {
                                        new_password: tempResetPwByUser[uid],
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 font-semibold disabled:opacity-40"
                                  >
                                    <KeyRound className="w-3.5 h-3.5 inline" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handlePatchPlatformUser(uid, { is_active: !isActive })
                                    }
                                    className={`px-2.5 py-1 rounded-lg border font-semibold ${
                                      isActive
                                        ? "border-rose-400 text-rose-600"
                                        : "border-emerald-500 text-emerald-700"
                                    }`}
                                  >
                                    {isActive
                                      ? tr(lang, "تجميد", "Suspend")
                                      : tr(lang, "تفعيل", "Activate")}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Global Active Sessions Across Platform */}
              <div className="spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {tr(
                      lang,
                      "مراقبة الجلسات النشطة عبر المنصة والمتاجر",
                      "Global Active Sessions Across Platform & Stores"
                    )}
                  </h2>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {globalSessions.length} {tr(lang, "جلسات متصلة", "active sessions")}
                  </span>
                </div>
                {globalSessions.length === 0 ? (
                  <p className="text-slate-500">
                    {tr(
                      lang,
                      "لا توجد جلسات كلمات مرور مفتوحة حالياً.",
                      "No active user password sessions found."
                    )}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-[#1c382f] rounded-xl border border-slate-200 dark:border-[#1c382f]">
                    {globalSessions.map((sess) => (
                      <div
                        key={sess.session_id}
                        className="p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {sess.full_name || sess.email || sess.user_id}{" "}
                            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                              · {sess.platform_role || "USER"}
                            </span>
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            IP: <bdi dir="ltr">{sess.ip_address}</bdi> ·{" "}
                            {formatDateTimeDdMmYyyy(
                              sess.last_seen_at ? new Date(sess.last_seen_at) : undefined
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRevokeGlobalSession(sess.session_id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-300 font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{tr(lang, "إنهاء الجلسة", "Revoke Session")}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ================================================================
              4. PLATFORM LANDING PAGE STUDIO & GLOBAL THEME ENGINE
             ================================================================ */}
          {section === "landing_studio" && (
            <section className="spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 sm:p-6 space-y-6 text-xs">
              <UniversalFormOpsBar
                enableDraftsAndApprovals
                scope="platform"
                module="landing_studio"
                formKey="platform_landing_studio_form"
                titleAr="استوديو التحكم بالواجهة العامة للمنصة والسمات وحسابات التسوية"
                titleEn="Platform Landing Page Studio, Theme Engine & Settlement Configuration"
                getFormData={() => studioForm as unknown as Record<string, unknown>}
                onApplyDraft={(data) =>
                  setStudioForm((prev) => ({ ...prev, ...(data as Partial<PlatformStudioConfig>) }))
                }
                approvalActionType="update_landing_studio"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1c382f]">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-500" />
                    <span>
                      {tr(
                        lang,
                        "استوديو واجهة المنصة والسمات الضوئية (Landing Studio)",
                        "Platform Landing Page Studio & Lightable Theme Engine"
                      )}
                    </span>
                  </h1>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr(
                      lang,
                      "أي تعديل تنشره هنا ينعكس فوراً على الصفحة الرئيسية (spareparts-ye.online) وسمات جميع المتاجر.",
                      "Changes published here immediately update the live landing page and global platform/store themes."
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveLandingStudioDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] font-bold"
                  >
                    <Save className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{tr(lang, "حفظ كمسودة", "Save Draft")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitLandingStudioApproval}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/60 text-amber-700 dark:text-amber-300 font-bold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{tr(lang, "إرسال للاعتماد", "Submit for Approval")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePublishLandingStudio()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    <Check className="w-4 h-4" />
                    <span>{tr(lang, "نشر مباشر على الواجهة", "Publish Live")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetPlatformStudioConfig}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] text-slate-500"
                  >
                    {tr(lang, "استعادة الافتراضي", "Reset")}
                  </button>
                </div>
              </div>

              {/* Brand & Hero Editorial Copy */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "اسم المنصة (عربي)", "Platform Brand Title (AR)")}
                  </label>
                  <input
                    type="text"
                    value={studioForm.platformBrandAr}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, platformBrandAr: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "اسم المنصة (English)", "Platform Brand Title (EN)")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.platformBrandEn}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, platformBrandEn: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "العنوان الرئيسي للواجهة (Hero AR)", "Hero Headline (AR)")}
                  </label>
                  <input
                    type="text"
                    value={studioForm.heroTitleAr}
                    onChange={(e) => setStudioForm({ ...studioForm, heroTitleAr: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "العنوان الرئيسي للواجهة (Hero EN)", "Hero Headline (EN)")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.heroTitleEn}
                    onChange={(e) => setStudioForm({ ...studioForm, heroTitleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "الوصف التفصيلي (AR)", "Hero Description (AR)")}
                  </label>
                  <textarea
                    rows={2}
                    value={studioForm.heroDescriptionAr}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, heroDescriptionAr: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "الوصف التفصيلي (EN)", "Hero Description (EN)")}
                  </label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={studioForm.heroDescriptionEn}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, heroDescriptionEn: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
              </div>

              {/* Optional Announcement Banner */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1c382f] bg-slate-50/70 dark:bg-[#081511] p-4 space-y-3">
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studioForm.announcementEnabled}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, announcementEnabled: e.target.checked })
                    }
                    className="accent-emerald-600 w-4 h-4"
                  />
                  <span>
                    {tr(
                      lang,
                      "تفعيل شريط التنويه الرسمي أعلى الصفحة الرئيسية",
                      "Enable Official Top Announcement Banner on Landing Page"
                    )}
                  </span>
                </label>
                {studioForm.announcementEnabled && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={studioForm.announcementAr}
                      onChange={(e) =>
                        setStudioForm({ ...studioForm, announcementAr: e.target.value })
                      }
                      placeholder={tr(lang, "نص التنويه بالعربية...", "Arabic announcement...")}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-white dark:bg-[#0b1b16]"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={studioForm.announcementEn}
                      onChange={(e) =>
                        setStudioForm({ ...studioForm, announcementEn: e.target.value })
                      }
                      placeholder="English announcement..."
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-white dark:bg-[#0b1b16]"
                    />
                  </div>
                )}
              </div>

              {/* Settlement Accounts, Support Contacts & App Versions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "حساب بنك الكريمي الموحد", "Kuraimi Corporate Account")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.kuraimiAccount}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, kuraimiAccount: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "رقم التاجر للمحافظ الإلكترونية", "E-Wallet Merchant ID")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.ewalletMerchantId}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, ewalletMerchantId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "هاتف الدعم / واتساب المؤسسة", "Support Phone / WhatsApp")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.supportPhone}
                    onChange={(e) =>
                      setStudioForm({
                        ...studioForm,
                        supportPhone: e.target.value,
                        supportWhatsapp: e.target.value.replace(/[^0-9]/g, ""),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "إصدار حزمة ويندوز (.exe)", "Windows Desktop .exe Version")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.winExeVersion}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, winExeVersion: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "إصدار تطبيق أندرويد (.apk)", "Android Field .apk Version")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={studioForm.androidApkVersion}
                    onChange={(e) =>
                      setStudioForm({ ...studioForm, androidApkVersion: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "السمة اللونية وإضاءة الحواف", "Default Accent & Line-Cycle")}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={studioForm.defaultAccentTheme}
                      onChange={(e) => {
                        const val = e.target.value as AccentThemeId;
                        setStudioForm({ ...studioForm, defaultAccentTheme: val });
                        setAccentTheme(val);
                      }}
                      className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-semibold"
                    >
                      <option value="emerald">Emerald ({accentTheme === "emerald" ? "★" : ""})</option>
                      <option value="cobalt">Cobalt</option>
                      <option value="amber">Amber</option>
                      <option value="teal">Teal</option>
                    </select>
                    <select
                      value={studioForm.defaultGlowIntensity}
                      onChange={(e) => {
                        const val = e.target.value as GlowIntensityId;
                        setStudioForm({ ...studioForm, defaultGlowIntensity: val });
                        setGlowIntensity(val);
                      }}
                      className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-semibold"
                    >
                      <option value="subtle">Subtle ({glowIntensity === "subtle" ? "★" : ""})</option>
                      <option value="balanced">Balanced</option>
                      <option value="dynamic">Dynamic</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section Visibility Matrix */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1c382f] bg-slate-50/70 dark:bg-[#081511] p-4 space-y-3">
                <p className="font-bold text-slate-900 dark:text-white">
                  {tr(lang, "إظهار / إخفاء أقسام الصفحة الرئيسية", "Landing Page Section Visibility")}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      ["showQrVerifier", "بطاقة التحقق من الفواتير QR", "QR Voucher Verifier"],
                      ["showOemQuickSearch", "البحث الفوري بأرقام OEM", "Cross-Store OEM Search"],
                      ["showActivePortals", "دليل بوابات المنشآت النشطة", "Active Store Portals Grid"],
                      ["showInstantProvisioning", "الاشتراك والتفعيل الفوري", "Instant Store Provisioning"],
                      ["showLiveKpis", "شريط المؤشرات المالية والمخزنية", "Live Platform KPIs Strip"],
                      ["showOfficialApps", "قسم تطبيقات ويندوز وأندرويد", "Official EXE & APK Section"],
                    ] as const
                  ).map(([fieldKey, labelAr, labelEn]) => (
                    <label
                      key={fieldKey}
                      className="inline-flex items-center gap-2 cursor-pointer font-medium"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(studioForm[fieldKey])}
                        onChange={(e) =>
                          setStudioForm({ ...studioForm, [fieldKey]: e.target.checked })
                        }
                        className="accent-emerald-600 w-4 h-4"
                      />
                      <span>{tr(lang, labelAr, labelEn)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ================================================================
              5. SAAS PLANS & QUOTAS (3 CURRENCIES)
             ================================================================ */}
          {section === "plans_quotas" && (
            <section className="space-y-5">
              <UniversalFormOpsBar
                enableDraftsAndApprovals
                scope="platform"
                module="platform_plans"
                formKey="saas_plans_3ccy_matrix"
                titleAr="مصفوفة باقات اشتراك المتاجر والأسعار بثلاث عملات والحصص"
                titleEn="SaaS Subscription Plans, 3-Currency Pricing & Quotas Matrix"
                approvalActionType="update_plan_pricing"
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {state.plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#1c382f]">
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          {tr(lang, plan.nameAr, plan.nameEn)}
                        </h2>
                        <p className="font-mono text-[11px] uppercase text-emerald-700 dark:text-emerald-400">
                          TIER: {plan.id}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="font-bold text-slate-700 dark:text-slate-200">
                        {tr(lang, "التسعير الشهري بالعملات الثلاث", "Monthly Pricing (3 Currencies)")}
                      </p>
                      {(["USD", "SAR", "YER"] as Currency[]).map((ccy) => (
                        <div key={ccy} className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold">{ccy}</span>
                          <input
                            type="number"
                            min={0}
                            value={plan.prices[ccy]}
                            onChange={(e) =>
                              updatePlanDefinition(plan.id, {
                                prices: {
                                  ...plan.prices,
                                  [ccy]: Math.max(0, Number(e.target.value) || 0),
                                },
                              })
                            }
                            className="w-36 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono text-end tabular-nums"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#1c382f]">
                      <p className="font-bold text-slate-700 dark:text-slate-200">
                        {tr(lang, "الحصص التشغيلية للباقة", "Operational Quotas")}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span>{tr(lang, "الحد الأقصى للأصناف (SKUs)", "Max SKUs")}</span>
                        <input
                          type="number"
                          min={10}
                          value={plan.maxParts}
                          onChange={(e) =>
                            updatePlanDefinition(plan.id, {
                              maxParts: Math.max(10, Number(e.target.value) || 10),
                            })
                          }
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono text-end tabular-nums"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>{tr(lang, "المستودعات والفروع", "Max Warehouses")}</span>
                        <input
                          type="number"
                          min={1}
                          value={plan.maxWarehouses}
                          onChange={(e) =>
                            updatePlanDefinition(plan.id, {
                              maxWarehouses: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono text-end tabular-nums"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>{tr(lang, "مقاعد الموظفين", "Max Staff Seats")}</span>
                        <input
                          type="number"
                          min={1}
                          value={plan.maxStaffSeats}
                          onChange={(e) =>
                            updatePlanDefinition(plan.id, {
                              maxStaffSeats: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono text-end tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ================================================================
              6. OPERATIONAL APPROVALS, DRAFTS & SAAS PAYMENT PROOFS
             ================================================================ */}
          {section === "approvals_drafts" && (
            <div className="space-y-6">
              <UnifiedApprovalsAndDraftsCenter scope="platform" />

              {/* SaaS Subscription Payment Proofs Verification */}
              <section className="spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-emerald-600" />
                    <span>
                      {tr(
                        lang,
                        "اعتمادات إشعارات سداد اشتراكات المتاجر (SaaS Payment Proofs)",
                        "Store Subscription Payment Proof Approvals"
                      )}
                    </span>
                  </h2>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {pendingSaasProofs.length} {tr(lang, "بانتظار الاعتماد", "pending")}
                  </span>
                </div>

                {saasPaymentProofs.length === 0 ? (
                  <p className="text-slate-500">
                    {tr(
                      lang,
                      "لا توجد إشعارات سداد اشتراكات مسجلة.",
                      "No subscription payment proofs recorded."
                    )}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-[#1c382f] rounded-xl border border-slate-200 dark:border-[#1c382f]">
                    {saasPaymentProofs.map((proof) => (
                      <div
                        key={proof.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {proof.payerName} ·{" "}
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatMoney(proof.amount, proof.currency)}
                            </span>
                          </p>
                          <p className="text-slate-500 font-mono">
                            {proof.storeSlug} · {labelPaymentMethod(lang, proof.method)} · Ref:{" "}
                            {proof.transferReference || proof.referenceCode}
                          </p>
                        </div>

                        {proof.status === "pending" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={adminReviewNotes[proof.id] || ""}
                              onChange={(e) =>
                                setAdminReviewNotes((prev) => ({
                                  ...prev,
                                  [proof.id]: e.target.value,
                                }))
                              }
                              placeholder={tr(lang, "ملاحظة الاعتماد...", "Review note...")}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                reviewPaymentProof(
                                  proof.id,
                                  "approved",
                                  adminReviewNotes[proof.id] || "Approved by Super-Admin"
                                )
                              }
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                            >
                              {tr(lang, "اعتماد السداد", "Approve")}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                reviewPaymentProof(
                                  proof.id,
                                  "rejected",
                                  adminReviewNotes[proof.id] || "Rejected by Super-Admin"
                                )
                              }
                              className="px-3 py-1.5 rounded-lg border border-rose-400 text-rose-600 font-bold"
                            >
                              {tr(lang, "رفض", "Reject")}
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono font-bold uppercase">{proof.status}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ================================================================
              7. GOOGLE MAPS GEO-FLEET & LOGISTICS CORRIDORS
             ================================================================ */}
          {section === "geo_maps" && (
            <SpmpGoogleMapsHub
              scope="platform"
              titleAr="خريطة قيادة المنصة: مراكز قطع الغيار والمستودعات ومسارات التوريد بين المدن"
              titleEn="Super-Admin Geo Command: Regional Spare Parts Hubs, Warehouses & Logistics Routes"
            />
          )}

          {/* ================================================================
              8. STANDALONE, LOCAL DB, OFFLINE SYNC & APK/.EXE ARCHITECTURE
             ================================================================ */}
          {section === "offline_native_arch" && <StandaloneOfflineAndNativeAppsHub embedded />}

          {/* ================================================================
              9. GOVERNANCE AUDIT TRAIL
             ================================================================ */}
          {section === "audit_log" && (
            <section className="spmp-card rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-5 sm:p-6 space-y-4 text-xs">
              <UniversalFormOpsBar
                scope="platform"
                module="platform_stores"
                formKey="platform_governance_audit_log"
                titleAr="سجل التدقيق والحوكمة المركزي للمنصة والمتاجر"
                titleEn="SPMP Centralized Platform & Multi-Store Governance Audit Log"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(["all", "platform", "store"] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setAuditScopeFilter(sc)}
                      className={`px-3 py-1.5 rounded-lg border font-semibold ${
                        auditScopeFilter === sc
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "border-slate-300 dark:border-[#214237]"
                      }`}
                    >
                      {sc === "all"
                        ? tr(lang, "كل الأحداث", "All Scopes")
                        : sc === "platform"
                          ? tr(lang, "المنصة المركزية", "Platform")
                          : tr(lang, "المتاجر المعزولة", "Stores")}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder={tr(
                    lang,
                    "بحث بالمنفذ أو الإجراء أو المتجر...",
                    "Filter actor, action, target..."
                  )}
                  className="w-full sm:w-72 px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1c382f]">
                <table className="w-full text-start">
                  <thead className="bg-slate-50 dark:bg-[#081511] border-b border-slate-200 dark:border-[#1c382f]">
                    <tr>
                      <th className="px-3 py-2.5 text-start">{tr(lang, "التوقيت", "Timestamp")}</th>
                      <th className="px-3 py-2.5 text-start">{tr(lang, "النطاق", "Scope")}</th>
                      <th className="px-3 py-2.5 text-start">{tr(lang, "المنفذ", "Actor")}</th>
                      <th className="px-3 py-2.5 text-start">{tr(lang, "العملية", "Action")}</th>
                      <th className="px-3 py-2.5 text-start">{tr(lang, "الهدف / التفاصيل", "Target & Notes")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1c382f]">
                    {filteredAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0e221c]">
                        <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="px-3 py-2.5 font-mono uppercase">
                          {log.scope}
                          {log.storeSlug ? ` · ${log.storeSlug}` : ""}
                        </td>
                        <td className="px-3 py-2.5 font-semibold">{log.actor}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-900 dark:text-white">
                          {tr(lang, log.actionAr, log.actionEn)}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {log.target} {log.notes ? `— ${log.notes}` : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Provision New Store Modal (Direct / Save Draft / Submit Approval) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs p-4 flex items-center justify-center overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-[#1c382f] bg-white dark:bg-[#0b1b16] p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#1c382f]">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tr(lang, "تأسيس متجر معزول جديد على المنصة", "Provision New Isolated Store")}
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 rounded-lg border border-slate-300 dark:border-[#214237]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStoreDirect} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "اسم المتجر (عربي) *", "Store Name (AR) *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="شركة حضرموت لقطع الديزل"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "اسم المتجر (English)", "Store Name (EN)")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="Hadramout Diesel Parts"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "النطاق الفرعي (Slug) *", "Subdomain Slug *")}
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    {tr(lang, "الهاتف / واتساب", "Phone / WhatsApp")}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{tr(lang, "المدينة (AR)", "City (AR)")}</label>
                  <input
                    type="text"
                    value={cityAr}
                    onChange={(e) => setCityAr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{tr(lang, "المدينة (EN)", "City (EN)")}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={cityEn}
                    onChange={(e) => setCityEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{tr(lang, "الباقة", "Plan Tier")}</label>
                  <select
                    value={planTier}
                    onChange={(e) => setPlanTier(e.target.value as PlanTierId)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                  >
                    <option value="starter">Starter</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">{tr(lang, "العملة الأساسية", "Base Currency")}</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f] font-mono"
                  >
                    <option value="YER">YER</option>
                    <option value="SAR">SAR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">{tr(lang, "القطاع التخصصي", "Primary Vertical")}</label>
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value as PartVertical)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] bg-slate-50 dark:bg-[#08130f]"
                >
                  <option value="auto_vehicle">
                    {tr(lang, "السيارات والمركبات", "Automotive & Vehicles")}
                  </option>
                  <option value="industrial_generator_machinery">
                    {tr(lang, "المولدات والمعدات الثقيلة", "Generators & Heavy Machinery")}
                  </option>
                </select>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={mktOptIn}
                  onChange={(e) => setMktOptIn(e.target.checked)}
                  className="accent-emerald-600 w-4 h-4"
                />
                <span>
                  {tr(
                    lang,
                    "تفعيل النشر الاختياري في السوق الموحد للمنصة",
                    "Enable optional publishing to Platform Unified Marketplace"
                  )}
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#1c382f]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveNewStoreDraft}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-[#214237] font-bold"
                  >
                    {tr(lang, "حفظ كمسودة", "Save Draft")}
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitNewStoreForApproval}
                    className="px-3 py-2 rounded-xl border border-amber-500/60 text-amber-700 dark:text-amber-300 font-bold"
                  >
                    {tr(lang, "إرسال للاعتماد", "Submit for Approval")}
                  </button>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {tr(lang, "تأسيس وتفعيل فوري", "Provision Immediately")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-Over Operator Profile & Store Branding/Domain Drawer */}
      {panelOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-lg bg-white dark:bg-[#0a1a15] h-full overflow-y-auto p-5 space-y-4 border-s border-slate-200 dark:border-[#18332a]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#18332a]">
              <div className="flex items-center gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPanelTab("user_profile")}
                  className={`px-3 py-1.5 rounded-lg ${
                    panelTab === "user_profile"
                      ? "bg-emerald-600 text-white"
                      : "border border-slate-300 dark:border-[#214237]"
                  }`}
                >
                  {tr(lang, "ملفي والجلسات", "My Profile & Sessions")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPanelTab("store_profile");
                    void loadSelectedStoreProfile(selectedStoreSlugForProfile);
                  }}
                  className={`px-3 py-1.5 rounded-lg ${
                    panelTab === "store_profile"
                      ? "bg-emerald-600 text-white"
                      : "border border-slate-300 dark:border-[#214237]"
                  }`}
                >
                  {tr(lang, "هوية ونطاق المتجر", "Store Branding & Domain")}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="p-1.5 rounded-lg border border-slate-300 dark:border-[#214237]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {panelTab === "user_profile" && (
              <div className="space-y-4">
                <form
                  onSubmit={handleSaveUserProfile}
                  className="space-y-3 text-xs rounded-xl border border-slate-200 dark:border-[#1c382f] p-4 bg-slate-50 dark:bg-[#0d211b]"
                >
                  <p className="font-bold">
                    {tr(lang, "الملف الشخصي لمشغل المنصة", "Operator Profile")}
                  </p>
                  {meData ? (
                    <>
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          name={String(meData.full_name || meData.email || "Admin")}
                          imageUrl={String(meData.avatar_url || "") || undefined}
                          className="w-12 h-12"
                        />
                        <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 dark:border-[#214237] px-3 py-2 font-semibold">
                          {avatarUploadBusy
                            ? tr(lang, "جارٍ الرفع...", "Uploading...")
                            : tr(lang, "رفع صورة شخصية", "Upload Avatar")}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            disabled={avatarUploadBusy}
                            onChange={(event) => void handleUserAvatarUpload(event)}
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        value={String(meData.full_name || "")}
                        onChange={(e) => setMeData({ ...meData, full_name: e.target.value })}
                        placeholder="Full Name"
                        className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(meData.phone || "")}
                          onChange={(e) => setMeData({ ...meData, phone: e.target.value })}
                          placeholder="Phone"
                          className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                        />
                        <input
                          type="text"
                          value={String(meData.city || "")}
                          onChange={(e) => setMeData({ ...meData, city: e.target.value })}
                          placeholder="City"
                          className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold"
                      >
                        {tr(lang, "حفظ الملف الشخصي", "Save Profile")}
                      </button>
                    </>
                  ) : (
                    <p className="text-slate-500">
                      {tr(lang, "سجّل الدخول بحساب مستخدم لعرض الملف.", "Sign in with a user account.")}
                    </p>
                  )}
                </form>

                {meData && (
                  <>
                    <ChangePasswordForm
                      lang={lang}
                      getHeaders={getBearerHeaders}
                      onDone={(message) =>
                        setProcModal({
                          open: true,
                          status: "success",
                          title: tr(lang, "تم تغيير كلمة المرور", "Password changed"),
                          message,
                        })
                      }
                    />
                    <ActiveSessionsPanel
                      lang={lang}
                      getHeaders={getBearerHeaders}
                      onCurrentRevoked={() => {
                        setMeData(null);
                        setPanelOpen(false);
                        setAdminLocked(true);
                      }}
                    />
                  </>
                )}
              </div>
            )}

            {panelTab === "store_profile" && (
              <form
                onSubmit={handleSaveStoreProfile}
                className="space-y-2.5 text-xs rounded-xl border border-slate-200 dark:border-[#1c382f] p-4 bg-slate-50 dark:bg-[#0d211b]"
              >
                <label className="block font-bold">{tr(lang, "اختر المتجر", "Select Store")}</label>
                <select
                  value={selectedStoreSlugForProfile}
                  onChange={(e) => {
                    setSelectedStoreSlugForProfile(e.target.value);
                    void loadSelectedStoreProfile(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                >
                  {state.stores.map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.slug} — {tr(lang, s.nameAr, s.nameEn)}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-[#1c382f] bg-white/70 dark:bg-[#091813] p-3">
                  <StoreLogo
                    name={storeProfileForm.brand_name_en || selectedStoreSlugForProfile}
                    imageUrl={storeProfileForm.logo_url}
                    className="w-12 h-12"
                  />
                  <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 dark:border-[#214237] px-3 py-2 font-semibold">
                    {logoUploadBusy
                      ? tr(lang, "جارٍ الرفع...", "Uploading...")
                      : tr(lang, "رفع شعار المتجر", "Upload Store Logo")}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="sr-only"
                      disabled={logoUploadBusy}
                      onChange={(event) => void handleStoreLogoUpload(event)}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={storeProfileForm.brand_name_ar}
                    onChange={(e) =>
                      setStoreProfileForm({ ...storeProfileForm, brand_name_ar: e.target.value })
                    }
                    placeholder="Brand Name (AR)"
                    className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                  />
                  <input
                    type="text"
                    value={storeProfileForm.brand_name_en}
                    onChange={(e) =>
                      setStoreProfileForm({ ...storeProfileForm, brand_name_en: e.target.value })
                    }
                    placeholder="Brand Name (EN)"
                    className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={storeProfileForm.city}
                    onChange={(e) =>
                      setStoreProfileForm({ ...storeProfileForm, city: e.target.value })
                    }
                    placeholder="City"
                    className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                  />
                  <input
                    type="text"
                    value={storeProfileForm.phone}
                    onChange={(e) =>
                      setStoreProfileForm({ ...storeProfileForm, phone: e.target.value })
                    }
                    placeholder="Phone"
                    className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={storeProfileForm.subdomain_host}
                    onChange={(e) =>
                      setStoreProfileForm({ ...storeProfileForm, subdomain_host: e.target.value })
                    }
                    placeholder="<slug>.spareparts-ye.online"
                    className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813] font-mono"
                  />
                  <input
                    type="text"
                    value={storeProfileForm.custom_domain}
                    onChange={(e) =>
                      setStoreProfileForm({ ...storeProfileForm, custom_domain: e.target.value })
                    }
                    placeholder="Custom Domain (optional)"
                    className="px-3 py-2 rounded-lg border bg-white dark:bg-[#091813] font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={storeProfileForm.tax_or_cr_number}
                  onChange={(e) =>
                    setStoreProfileForm({ ...storeProfileForm, tax_or_cr_number: e.target.value })
                  }
                  placeholder="CR / Tax Number"
                  className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-[#091813]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  {tr(lang, "حفظ ملف المتجر والنطاق", "Save Store Profile & Domain")}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <ProcessingModal
        open={procModal.open}
        status={procModal.status}
        title={procModal.title}
        message={procModal.message}
        onClose={() => setProcModal((m) => ({ ...m, open: false }))}
      />
    </div>
  );
};

export interface AdminJobPollState {
  jobId: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "PARTIAL_FAILED" | "FAILED";
  progressPct: number;
  errorMessage?: string | null;
}

export function isTerminalAdminJobStatus(status: AdminJobPollState["status"]): boolean {
  return status === "SUCCEEDED" || status === "PARTIAL_FAILED" || status === "FAILED";
}

export async function dispatchAdminJob(
  endpoint: "/api/v1/admin/stores/provision" | "/api/v1/admin/fleet-migrations" | string,
  payload: Record<string, unknown>,
  token?: string | null
): Promise<{ jobId: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (res.status !== 202 && !res.ok) {
    throw new Error(`Admin job dispatch failed (${res.status})`);
  }
  const data = await res.json();
  return { jobId: String(data.jobId ?? data.job_id) };
}

export async function pollAdminAsyncJob(
  jobId: string,
  token?: string | null
): Promise<AdminJobPollState & { resultJson?: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/v1/admin/jobs/${encodeURIComponent(jobId)}`, { headers });
  if (!res.ok) {
    throw new Error(`Admin job poll failed (${res.status})`);
  }
  const data = await res.json();
  return {
    jobId: String(data.jobId ?? data.job_id ?? jobId),
    status: data.status,
    progressPct: Number(data.progressPct ?? data.progress_pct ?? 0),
    errorMessage: data.errorMessage ?? data.error_message ?? null,
    resultJson: data.resultJson ?? data.result_json ?? {},
  };
}

export async function fetchPlatformAuditLogs(token?: string | null) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch("/api/v1/admin/audit-logs", { headers });
  if (!res.ok) return [];
  return res.json();
}

export function usePlatformAdminJobs(token?: string | null) {
  const [activeJob, setActiveJob] = useState<
    (AdminJobPollState & { resultJson?: Record<string, unknown> }) | null
  >(null);
  const [polling, setPolling] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);

  const startAndPollJob = useCallback(
    async (
      endpoint: string,
      payload: Record<string, unknown>,
      intervalMs = 1500,
      maxPolls = 40
    ) => {
      setPolling(true);
      setJobError(null);
      try {
        const { jobId } = await dispatchAdminJob(endpoint, payload, token);
        let latest = await pollAdminAsyncJob(jobId, token);
        setActiveJob(latest);
        let attempts = 0;
        while (!isTerminalAdminJobStatus(latest.status) && attempts < maxPolls) {
          await new Promise((r) => setTimeout(r, intervalMs));
          latest = await pollAdminAsyncJob(jobId, token);
          setActiveJob(latest);
          attempts += 1;
        }
        return latest;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Async admin job failed";
        setJobError(msg);
        return null;
      } finally {
        setPolling(false);
      }
    },
    [token]
  );

  return {
    activeJob,
    polling,
    jobError,
    startAndPollJob,
    fetchPlatformAuditLogs,
  };
}
