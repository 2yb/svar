"use client";

import NextImage from "next/image";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Camera,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Construction,
  FileText,
  HardHat,
  Home,
  Heart,
  LockKeyhole,
  MapPin,
  Menu,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  FormEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Language, TranslationKey, translations } from "@/lib/translations";
import {
  ConstructionStage,
  createInitialJourney,
} from "@/lib/construction-journey";
import {
  Category,
  ContractorEntry,
  Expense,
  Material,
  Payment,
  ProjectState,
  STORAGE_KEY,
  WorkUpdate,
  createInitialProjectState,
} from "@/lib/project-state";
import { CONTRACTOR_NAME, latestContractorAdvance } from "@/lib/contractor-ledger";
import { removePayment, updatePayment } from "@/lib/payment-corrections";
import {
  PublicSyncStatus,
  usePublicProjectSync,
} from "@/app/hooks/use-public-project-sync";
import { useIntro } from "@/app/hooks/use-intro";
import { useAnimatedBackground } from "@/app/hooks/use-animated-background";
import { useScrollReveal } from "@/app/hooks/use-scroll-reveal";
import { useColorTheme } from "@/app/hooks/use-color-theme";
import { useDialogFocus } from "@/app/hooks/use-dialog-focus";
import { ProjectAssistant } from "@/app/components/project-assistant";
import AnimatedNumber from "@/app/components/animated-number";
import {
  FamilyContact,
  FamilyDocument,
  SavedPlace,
  normalizePlaces,
} from "@/lib/family-records";

type MainTab = "home" | "expenses" | "work" | "materials" | "more";
const TabTransition = dynamic(() => import("@/app/components/tab-transition"), { ssr: false });
const screenLoading = () => (
  <div className="screen-loading" role="status" aria-label="Loading / लोड हो रहा है">
    <span className="loading-skeleton" />
    <span className="loading-skeleton" />
    <span className="loading-skeleton" />
  </div>
);
const ConstructionJourney = dynamic(() => import("@/app/components/construction-journey").then((module) => module.ConstructionJourney), { loading: screenLoading });
const WeeklyConstructionReport = dynamic(() => import("@/app/components/construction-journey").then((module) => module.WeeklyConstructionReport), { loading: screenLoading });
const ContactsModule = dynamic(() => import("@/app/components/family-modules").then((module) => module.ContactsModule), { loading: screenLoading });
const DocumentsModule = dynamic(() => import("@/app/components/family-modules").then((module) => module.DocumentsModule), { loading: screenLoading });
const FinancialReportsModule = dynamic(() => import("@/app/components/family-modules").then((module) => module.FinancialReportsModule), { loading: screenLoading });
const PlacesModule = dynamic(() => import("@/app/components/family-modules").then((module) => module.PlacesModule), { loading: screenLoading });
type SavedPhoto = { title: string; data: string };
type ModalAction =
  | "expense"
  | "payment"
  | "editPayment"
  | "contractor"
  | "attendance"
  | "material"
  | "update"
  | "budget"
  | "photo"
  | "place"
  | "project"
  | null;

const publicSyncKeys: Record<PublicSyncStatus, TranslationKey> = {
  connecting: "sharedSyncConnecting",
  saving: "sharedSyncSaving",
  synced: "sharedSyncComplete",
  unconfigured: "sharedSyncUnavailable",
  "setup-needed": "sharedSyncSetupNeeded",
  error: "sharedSyncError",
};

const expenseCategories: Category[] = [
  "contractor", "labor", "cement", "steel", "sand", "bricks", "aggregate",
  "plumbing", "electrical", "tiles", "paint", "doors", "woodwork", "transport",
  "equipment", "engineer", "architect", "miscellaneous",
];
const materialUnits: TranslationKey[] = [
  "bags",
  "kg",
  "quintal",
  "cft",
  "pieces",
  "trips",
  "feet",
  "sqft",
];

const projectDetails = (data: ProjectState, t: Translate) =>
  `${data.plotSize} ${t("feetUnit")} · ${t(data.orientation === "north" ? "northFacing" : "other")} · ${t(data.constructionType)}`;

const formatMoney = (value: number, language: Language) =>
  new Intl.NumberFormat(language === "hi" ? "hi-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);

const todayValue = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const formatToday = (language: Language) =>
  new Date().toLocaleDateString(language === "hi" ? "hi-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Image could not be read."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Image could not be read."));
        return;
      }
      const image = new Image();
      image.onerror = () => reject(new Error("Image could not be decoded."));
      image.onload = () => {
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Image could not be resized."));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const resized = canvas.toDataURL("image/jpeg", 0.68);
        if (resized.length > 1_000_000) {
          reject(new Error("Resized image is too large."));
          return;
        }
        resolve(resized);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function BrandMark() {
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 132 48"
      role="img"
      aria-label="SVAR"
    >
      <text className="brand-letters" x="1" y="37">SVAR</text>
    </svg>
  );
}

function PhotoLightbox({
  photo,
  closeLabel,
  onClose,
}: {
  photo: SavedPhoto;
  closeLabel: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, true, onClose);

  return (
    <div
      ref={dialogRef}
      className="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={photo.title}
      tabIndex={-1}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="photo-lightbox-close"
        onClick={onClose}
        aria-label={closeLabel}
      >
        <X size={22} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="photo-lightbox-image" src={photo.data} alt={photo.title} />
      <p className="photo-lightbox-title">{photo.title}</p>
    </div>
  );
}

export default function HomePage() {
  const [data, setData] = useState<ProjectState>(createInitialProjectState);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<MainTab>("home");
  const [hasNavigated, setHasNavigated] = useState(false);
  useScrollReveal(tab);
  const [todayLabel, setTodayLabel] = useState("");
  const [today, setToday] = useState("");
  const [modal, setModal] = useState<ModalAction>(null);
  const [editingPaymentSnapshot, setEditingPaymentSnapshot] = useState<Payment | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [balanceReviewNeeded, setBalanceReviewNeeded] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<SavedPhoto | null>(null);
  const [toast, setToast] = useState("");
  const [formError, setFormError] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const intro = useIntro();
  const background = useAnimatedBackground();
  const theme = useColorTheme();
  const introEnterRef = useRef<HTMLButtonElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  useDialogFocus(introRef, intro.showIntro);
  const dialogOpen = intro.showIntro || modal !== null || selectedPhoto !== null || deletingPaymentId !== null;

  useEffect(() => {
    if (intro.ready && intro.showIntro) introEnterRef.current?.focus();
  }, [intro.ready, intro.showIntro]);

  const language = data.language;
  const t = (key: TranslationKey) => translations[language][key];
  const publicSyncStatus = usePublicProjectSync({
    data,
    enabled: ready,
    setData,
  });

  const lockApp = async () => {
    try {
      const response = await fetch("/api/access/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error(`App lock returned HTTP ${response.status}.`);
      }
      window.location.replace("/unlock");
    } catch (error) {
      console.error("Could not lock SVAR.", error);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let savedLanguage: Language = "hi";
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<ProjectState>;
          const initialState = createInitialProjectState();
          savedLanguage =
            parsed.language === "en" ? "en" : "hi";
          setData({
            ...initialState,
            ...parsed,
            projectName: parsed.projectName?.replace(/SVARP/g, "SVAR") ?? "SVAR House",
            language: savedLanguage,
            budgetHistory: parsed.budgetHistory ?? [],
            expenses: parsed.expenses ?? [],
            payments: (parsed.payments ?? []).map((payment) => ({
              ...payment,
              description: payment.description ?? "",
            })),
            materials: parsed.materials ?? [],
            updates: parsed.updates ?? [],
            places: normalizePlaces(parsed.places),
            photos: parsed.photos ?? [],
            familyMembers: [],
            familyPhoto: null,
            contacts: parsed.contacts ?? [],
            documents: parsed.documents ?? [],
            cloudProjectId: parsed.cloudProjectId ?? null,
            cloudRevision: parsed.cloudRevision ?? 0,
            journey: Array.isArray(parsed.journey)
              ? parsed.journey.map((stage) => ({
                  ...stage,
                  notApplicableReason: stage.notApplicableReason ?? "",
                  activities: (stage.activities ?? []).map((activity) => ({
                    ...activity,
                    notApplicableReason: activity.notApplicableReason ?? "",
                    updates: activity.updates ?? [],
                  })),
                }))
              : createInitialJourney(),
          });
        }
      } catch (error) {
        console.error("Could not load saved SVAR records.", error);
        setToast(translations[savedLanguage].savedRecordsLoadError);
      } finally {
        setToday(todayValue());
        setTodayLabel(formatToday(savedLanguage));
        setReady(true);
      }
    }, 0);

    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        void navigator.serviceWorker
          .register("/sw.js", { updateViaCache: "none" })
          .then((registration) => registration.update())
          .catch((error: unknown) => {
            console.error("SVAR offline support could not be enabled.", error);
          });
      } else {
        const wasControlledByServiceWorker =
          navigator.serviceWorker.controller !== null;
        void (async () => {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((registration) => registration.unregister()));
          const cacheNames = await window.caches.keys();
          await Promise.all(
            cacheNames
              .filter((name) => name.startsWith("svarp-shell-") || name.startsWith("svar-shell-"))
              .map((name) => window.caches.delete(name)),
          );
          const reloadKey = "svar-dev-service-worker-cleanup";
          if (wasControlledByServiceWorker && sessionStorage.getItem(reloadKey) !== "done") {
            sessionStorage.setItem(reloadKey, "done");
            window.location.reload();
          } else if (!wasControlledByServiceWorker) {
            sessionStorage.removeItem(reloadKey);
          }
        })().catch((error: unknown) => {
          console.error("SVAR development cache cleanup failed.", error);
        });
      }
    }
    const dateTimer = window.setInterval(() => setToday(todayValue()), 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(dateTimer);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error("Could not save SVAR records on this device.", error);
      window.setTimeout(
        () => setToast(translations[language].savedRecordsWriteError),
        0,
      );
    }
  }, [data, language, ready]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const totalSpent = useMemo(
    () => data.expenses.reduce((total, item) => total + item.amount, 0),
    [data.expenses],
  );
  const totalPaid = useMemo(
    () => data.payments.reduce((total, item) => total + item.amount, 0),
    [data.payments],
  );
  const openAction = (action: ModalAction) => {
    setFormError("");
    setEditingPaymentSnapshot(null);
    setModal(action);
  };
  const openPaymentEdit = (payment: Payment) => {
    setFormError("");
    setEditingPaymentSnapshot(payment);
    setModal("editPayment");
  };
  const paymentToDelete = data.payments.find((payment) => payment.id === deletingPaymentId);
  const paymentToEdit = data.payments.find((payment) => payment.id === editingPaymentSnapshot?.id);
  const paymentChanged = Boolean(
    editingPaymentSnapshot && paymentToEdit &&
    JSON.stringify(editingPaymentSnapshot) !== JSON.stringify(paymentToEdit),
  );

  const addRecord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    const values = new FormData(event.currentTarget);
    const amount = Number(values.get("amount"));
    const title = String(values.get("title") ?? "").trim();
    const payerChoice = String(values.get("payerChoice") ?? "");
    const payer = (payerChoice === "__other__"
      ? String(values.get("payerOther") ?? "")
      : payerChoice).trim();

    if (modal === "expense") {
      if (!title) return setFormError(t("titleRequired"));
      if (!Number.isFinite(amount) || amount <= 0)
        return setFormError(t("amountRequired"));
      const category = String(values.get("category")) as Category;
      const record: Expense = {
        id: crypto.randomUUID(),
        title,
        amount,
        category,
        person: String(values.get("person") ?? "").trim(),
        date: String(values.get("date") || todayValue()),
      };
      setData((current) => ({
        ...current,
        expenses: [record, ...current.expenses],
      }));
      setToast(t("expenseSaved"));
    } else if (modal === "payment" || modal === "editPayment") {
      if (!title) return setFormError(t("titleRequired"));
      if (!Number.isFinite(amount) || amount <= 0)
        return setFormError(t("amountRequired"));
      if ((modal === "payment" && !payer) || payer.length > 200) return setFormError(t("payerRequired"));
      const changes = {
        person: title,
        amount,
        method: String(values.get("method") ?? "cash"),
        date: String(values.get("date") || todayValue()),
        description: String(values.get("description") ?? "").trim(),
        payer,
      };
      if (modal === "editPayment") {
        if (!paymentToEdit) return setFormError(t("paymentNoLongerExists"));
        if (paymentChanged) return setFormError(t("paymentChangedElsewhere"));
        if (data.contractorEntries.some((entry) => entry.paymentId === paymentToEdit.id)) {
          setBalanceReviewNeeded(true);
        }
        setData((current) => updatePayment(current, paymentToEdit.id, changes));
        setToast(t("paymentUpdated"));
      } else {
        const record: Payment = {
          id: crypto.randomUUID(),
          ...changes,
          advance: false,
          contractorLedger: false,
        };
        setData((current) => ({
          ...current,
          payments: [record, ...current.payments],
        }));
        setToast(t("paymentSaved"));
      }
    } else if (modal === "contractor") {
      const advanceText = String(values.get("advanceAmount") ?? "").trim();
      const paidText = String(values.get("amount") ?? "").trim();
      const workText = String(values.get("workAmount") ?? "").trim();
      const countText = String(values.get("labourCount") ?? "").trim();
      const advanceAmount = Number(advanceText);
      const paidAmount = paidText ? Number(paidText) : 0;
      const workAmount = workText ? Number(workText) : null;
      const labourCount = countText ? Number(countText) : null;
      if (!advanceText || !Number.isFinite(advanceAmount) || advanceAmount < 0 ||
        !Number.isFinite(paidAmount) || paidAmount < 0 ||
        (workAmount !== null && (!Number.isFinite(workAmount) || workAmount < 0))) {
        return setFormError(t("contractorMoneyError"));
      }
      if (labourCount !== null && (!Number.isSafeInteger(labourCount) || labourCount < 0)) {
        return setFormError(t("workersCountError"));
      }
      const date = String(values.get("date") ?? "");
      const parsedDate = new Date(`${date}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date || date > todayValue()) {
        return setFormError(t("contractorDateError"));
      }
      const paymentId = paidAmount > 0 ? crypto.randomUUID() : null;
      if (payerChoice && !paymentId) return setFormError(t("payerNeedsPayment"));
      if (paymentId && ((payerChoice === "__other__" && !payer) || payer.length > 200)) {
        return setFormError(t("payerRequired"));
      }
      const description = String(values.get("description") ?? "").trim();
      const entry: ContractorEntry = {
        id: crypto.randomUUID(),
        person: CONTRACTOR_NAME,
        date,
        createdAt: new Date().toISOString(),
        advance: advanceAmount,
        labourCount,
        workAmount,
        description,
        paymentId,
      };
      const payment: Payment | null = paymentId ? {
        id: paymentId,
        person: CONTRACTOR_NAME,
        date,
        amount: paidAmount,
        method: String(values.get("method") ?? "cash"),
        payer,
        description,
        advance: false,
        contractorLedger: false,
      } : null;
      setData((current) => ({
        ...current,
        contractorEntries: [entry, ...current.contractorEntries],
        payments: payment ? [payment, ...current.payments] : current.payments,
      }));
      setBalanceReviewNeeded(false);
      setToast(t("contractorSaved"));
    } else if (modal === "attendance") {
      const count = Number(values.get("count"));
      if (!Number.isInteger(count) || count < 0)
        return setFormError(t("workersCountError"));
      setData((current) => ({ ...current, workersToday: count }));
      setToast(t("attendanceSaved"));
    } else if (modal === "material") {
      if (!title) return setFormError(t("titleRequired"));
      const quantity = Number(values.get("quantity"));
      if (!Number.isFinite(quantity) || quantity <= 0)
        return setFormError(t("amountRequired"));
      const photoFile = values.get("photo");
      let photo: string | null = null;
      if (photoFile instanceof File && photoFile.size > 0) {
        if (!photoFile.type.startsWith("image/"))
          return setFormError(t("photoTypeError"));
        if (photoFile.size > 8 * 1024 * 1024)
          return setFormError(t("photoSizeError"));
        setFormBusy(true);
        try {
          photo = await resizeImage(photoFile);
        } catch (error) {
          console.error("Could not read the material photo.", error);
          setFormError(
            error instanceof Error && error.message === "Resized image is too large."
              ? t("photoResizeError")
              : t("photoReadError"),
          );
          return;
        } finally {
          setFormBusy(false);
        }
      }
      const record: Material = {
        id: crypto.randomUUID(),
        name: title,
        quantity,
        unit: String(values.get("unit") ?? "bags"),
        date: String(values.get("date") || todayValue()),
        photo,
      };
      setData((current) => ({
        ...current,
        materials: [record, ...current.materials],
      }));
      setToast(t("materialSaved"));
    } else if (modal === "update") {
      if (!title) return setFormError(t("titleRequired"));
      const record: WorkUpdate = {
        id: crypto.randomUUID(),
        title,
        stage: String(values.get("stage") ?? "otherStage"),
        date: String(values.get("date") || todayValue()),
      };
      setData((current) => ({
        ...current,
        updates: [record, ...current.updates],
      }));
      setToast(t("updateSaved"));
    } else if (modal === "budget") {
      const budget = Number(values.get("amount"));
      const reason = String(values.get("reason") ?? "").trim();
      if (!Number.isFinite(budget) || budget <= 0)
        return setFormError(t("amountRequired"));
      if (!reason) return setFormError(t("budgetReasonRequired"));
      setData((current) => ({
        ...current,
        budget,
        budgetReason: reason,
        budgetHistory: [
          {
            id: crypto.randomUUID(),
            amount: budget,
            reason,
            date: todayValue(),
          },
          ...current.budgetHistory,
        ],
      }));
      setToast(t("budgetSaved"));
    } else if (modal === "place") {
      if (!title) return setFormError(t("titleRequired"));
      const record: SavedPlace = {
        id: crypto.randomUUID(),
        name: title,
        address: String(values.get("address") ?? "").trim(),
        latitude: null,
        longitude: null,
        category: "other",
      };
      setData((current) => ({ ...current, places: [record, ...current.places] }));
      setToast(t("updateSaved"));
    } else if (modal === "project") {
      const projectName = String(values.get("projectName") ?? "").trim();
      const city = String(values.get("city") ?? "").trim();
      const plotSize = String(values.get("plotSize") ?? "").trim();
      if (!projectName || !city || !plotSize)
        return setFormError(t("titleRequired"));
      setData((current) => ({
        ...current,
        projectName,
        city,
        plotSize,
        orientation: String(values.get("orientation")) === "north" ? "north" : "other",
        constructionType:
          String(values.get("constructionType")) === "gPlusOne"
            ? "gPlusOne"
            : "other",
      }));
      setToast(t("projectSaved"));
    }
    setModal(null);
    setEditingPaymentSnapshot(null);
  };

  const savePhoto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    const form = event.currentTarget;
    const values = new FormData(form);
    const title = String(values.get("title") ?? "").trim();
    const file = values.get("photo");
    if (!title) return setFormError(t("titleRequired"));
    if (!(file instanceof File) || file.size === 0)
      return setFormError(t("photoChooseError"));
    if (!file.type.startsWith("image/"))
      return setFormError(t("photoTypeError"));
    if (file.size > 8 * 1024 * 1024)
      return setFormError(t("photoSizeError"));

    setFormBusy(true);
    try {
      const photoData = await resizeImage(file);
      const photo = JSON.stringify({ title, data: photoData });
      setData((current) => ({ ...current, photos: [photo, ...current.photos] }));
      setToast(t("photoSaved"));
      setModal(null);
    } catch (error) {
      console.error("Could not read the selected photo.", error);
      setFormError(
        error instanceof Error && error.message === "Resized image is too large."
          ? t("photoResizeError")
          : t("photoReadError"),
      );
    } finally {
      setFormBusy(false);
    }
  };

  const changeTab = (next: MainTab) => {
    if (next !== tab) setHasNavigated(true);
    setTab(next);
  };

  const tabItems: { id: MainTab; label: TranslationKey; icon: ReactNode }[] = [
    { id: "home", label: "home", icon: <Home size={21} /> },
    { id: "expenses", label: "expenses", icon: <ReceiptText size={21} /> },
    { id: "work", label: "work", icon: <Construction size={21} /> },
    { id: "materials", label: "materials", icon: <Package size={21} /> },
    { id: "more", label: "more", icon: <Menu size={21} /> },
  ];

  return (
    <main className="app-shell" data-theme={theme.dark ? "svar-dark" : "svar"}>
      <div className="ambient-wallpaper" data-animated={background.animated} data-visible={background.visible} aria-hidden="true">
        <span className="ambient-grid" />
      </div>
      <aside className="sidebar" inert={dialogOpen}>
        <div className="brand-wrap">
          <BrandMark />
          <span className="brand-tagline">{t("tagline")}</span>
        </div>
        <div className="project-switcher">
          <div className="project-avatar">S</div>
          <div className="project-copy">
            <strong>{data.projectName}</strong>
            <span>{data.city}</span>
          </div>
          <ChevronDown size={17} />
        </div>
        <nav className="side-nav" aria-label={t("menu")}>
          <p className="nav-caption">{t("menu")}</p>
          {tabItems.map((item) => (
            <button
              className={`btn btn-ghost side-nav-item ${tab === item.id ? "active" : ""}`}
              key={item.id}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => changeTab(item.id)}
            >
              {item.icon}
              <span>{t(item.label)}</span>
              {tab === item.id && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="settings-link" onClick={() => changeTab("more")}>
            <Settings size={19} />
            <span>{t("settings")}</span>
          </button>
        </div>
      </aside>

      <section className="main-panel" inert={dialogOpen}>
        <header className="topbar">
          <button
            className="mobile-brand"
            onClick={() => changeTab("home")}
            aria-label={`SVAR — ${t("home")}`}
          >
            <BrandMark />
          </button>
          <div className="topbar-title">
            <span>{t(tab === "home" ? "dashboard" : tab)}</span>
            <span className="topbar-project">
              {data.projectName} <span className="tiny-dot" /> {data.city}
            </span>
          </div>
          <div className="topbar-actions">
            <span className={`badge shared-sync-status sync-${publicSyncStatus}`} role="status">
              <span className="shared-sync-dot" aria-hidden="true" />
              {t(publicSyncKeys[publicSyncStatus])}
            </span>
            <button
              className="btn btn-ghost language-toggle"
              onClick={() => {
                const nextLanguage = language === "hi" ? "en" : "hi";
                setData((current) => ({ ...current, language: nextLanguage }));
                setTodayLabel(formatToday(nextLanguage));
              }}
              aria-label={`${t("language")}: ${language === "hi" ? t("hindi") : t("english")}`}
            >
              {language === "hi" ? t("hindi") : t("english")}
              <ChevronDown size={15} />
            </button>
            <button
              className="btn btn-ghost app-lock-button"
              onClick={() => void lockApp()}
              aria-label={t("lockApp")}
              title={t("lockApp")}
            >
              <LockKeyhole size={17} />
            </button>
          </div>
          <div className="scroll-progress" aria-hidden="true" />
        </header>

        <div className="page-content">
          {hasNavigated && <TabTransition key={tab} />}
          {tab === "home" && (
            <HomeDashboard
              t={t}
              todayLabel={todayLabel}
              today={today}
              data={data}
              onAction={openAction}
              onPhotoClick={setSelectedPhoto}
            />
          )}
          {tab === "expenses" && (
            <ExpensesPage
              t={t}
              language={language}
              data={data}
              totalSpent={totalSpent}
              totalPaid={totalPaid}
              today={today}
              onAction={openAction}
              onEditPayment={openPaymentEdit}
              onDeletePayment={(payment) => setDeletingPaymentId(payment.id)}
              balanceReviewNeeded={balanceReviewNeeded}
              onDismissBalanceReview={() => setBalanceReviewNeeded(false)}
            />
          )}
          {tab === "work" && (
            <WorkPage
              t={t}
              language={language}
              data={data}
              onAction={openAction}
              onPhotoClick={setSelectedPhoto}
              onUpdateJourney={(journey) =>
                setData((current) => ({ ...current, journey }))
              }
            />
          )}
          {tab === "materials" && (
            <MaterialsPage t={t} data={data} onAction={openAction} />
          )}
          {tab === "more" && (
            <MorePage
              t={t}
              language={language}
              data={data}
              onAction={openAction}
              onChangeLanguage={(nextLanguage) => {
                setData((current) => ({ ...current, language: nextLanguage }));
                setTodayLabel(formatToday(nextLanguage));
              }}
              onChangeContacts={(contacts) =>
                setData((current) => ({ ...current, contacts }))
              }
              onChangePlaces={(places) =>
                setData((current) => ({ ...current, places }))
              }
              onChangeDocuments={(documents) =>
                setData((current) => ({ ...current, documents }))
              }
              publicSyncStatus={publicSyncStatus}
              backgroundEnabled={background.enabled}
              backgroundError={background.error}
              onToggleBackground={background.toggle}
              darkTheme={theme.dark}
              themeError={theme.error}
              onToggleTheme={theme.toggle}
            />
          )}
        </div>
      </section>

      <nav className="mobile-nav" aria-label={t("menu")} inert={dialogOpen}>
        {tabItems.map((item) => (
          <button
            key={item.id}
            className={`btn btn-ghost ${tab === item.id ? "active" : ""}`}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => changeTab(item.id)}
          >
            {item.icon}
            <span>{t(item.label)}</span>
          </button>
        ))}
      </nav>

      {modal && (
        <ActionModal
          action={modal}
          t={t}
          data={data}
          editingPayment={paymentToEdit ? editingPaymentSnapshot ?? undefined : undefined}
          paymentChanged={paymentChanged}
          busy={formBusy}
          error={formError}
          onSubmit={modal === "photo" ? savePhoto : addRecord}
          onAction={openAction}
          onClose={() => {
            setModal(null);
            setEditingPaymentSnapshot(null);
            setFormError("");
          }}
        />
      )}
      {deletingPaymentId !== null && (
        <PaymentDeleteModal
          t={t}
          payment={paymentToDelete}
          language={language}
          linked={data.contractorEntries.some((entry) => entry.paymentId === deletingPaymentId)}
          onClose={() => setDeletingPaymentId(null)}
          onConfirm={() => {
            if (!paymentToDelete) return;
            const linked = data.contractorEntries.some((entry) => entry.paymentId === paymentToDelete.id);
            setData((current) => removePayment(current, paymentToDelete.id));
            setDeletingPaymentId(null);
            if (linked) setBalanceReviewNeeded(true);
            setToast(t(linked ? "linkedPaymentDeleted" : "paymentDeleted"));
          }}
        />
      )}
      {selectedPhoto && (
        <PhotoLightbox
          photo={selectedPhoto}
          closeLabel={t("close")}
          onClose={() => setSelectedPhoto(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      {intro.error && <div className="intro-error" role="status">{t("introError")}</div>}
      {intro.showIntro && (
        <div ref={introRef} className="intro-screen" role="dialog" aria-modal="true" aria-labelledby="intro-title" tabIndex={-1}>
          <div className="intro-content">
            <BrandMark />
            <p className="intro-eyebrow">{t("tagline")}</p>
            <h1 id="intro-title">{t("introDescription")}</h1>
            <button ref={introEnterRef} className="primary-button intro-enter" disabled={!intro.ready} onClick={intro.enter}>
              {t("tapToEnter")} <ArrowRight size={19} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

type Translate = (key: TranslationKey) => string;

function PageHeading({
  eyebrow,
  title,
  detail,
  action,
}: {
  eyebrow?: string;
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {action}
    </div>
  );
}

function HomeDashboard({
  t,
  todayLabel,
  today,
  data,
  onAction,
  onPhotoClick,
}: {
  t: Translate;
  todayLabel: string;
  today: string;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onPhotoClick: (photo: SavedPhoto) => void;
}) {
  const quickActions: {
    title: TranslationKey;
    icon: ReactNode;
    action: ModalAction;
    color: string;
  }[] = [
    {
      title: "addExpense",
      icon: <ReceiptText size={21} />,
      action: "expense",
      color: "rose",
    },
    {
      title: "givePayment",
      icon: <Banknote size={21} />,
      action: "payment",
      color: "honey",
    },
    {
      title: "laborArrived",
      icon: <HardHat size={21} />,
      action: "attendance",
      color: "sky",
    },
    {
      title: "materialArrived",
      icon: <Package size={21} />,
      action: "material",
      color: "leaf",
    },
    {
      title: "addPhoto",
      icon: <Camera size={21} />,
      action: "photo",
      color: "lilac",
    },
    {
      title: "addPlace",
      icon: <MapPin size={21} />,
      action: "place",
      color: "clay",
    },
  ];
  const recentUpdates = data.updates.slice(0, 3);
  const latestPhoto = data.photos[0]
    ? (JSON.parse(data.photos[0]) as SavedPhoto)
    : null;
  const latestUpdate = recentUpdates[0];
  const latestPlace = data.places[0];

  return (
    <>
      <ContractorAdvances data={data} t={t} today={today} onAction={onAction} />
      <section className="home-hero">
        <div className="hero-copy">
          <div className="hero-date">
            <Sun size={16} />
            <span>{todayLabel}</span>
          </div>
          <p className="hero-greeting">{t("greeting")}</p>
          <h1>{t("homeMotto")}</h1>
          <p className="hero-subtitle">{t("homeSubtitle")}</p>
          <div className="hero-project">
            <span className="hero-project-seal">S</span>
            <span>
              <strong>{data.projectName}</strong>
              <small>{data.city} <span className="hero-divider">·</span> {projectDetails(data, t)}</small>
            </span>
          </div>
        </div>
        <div className="house-art" role="img" aria-label={t("houseIllustration")}>
          <span className="art-cloud cloud-one" />
          <span className="art-cloud cloud-two" />
          <span className="art-sun"><Sun size={24} /></span>
          <span className="art-bubble bubble-one" />
          <span className="art-bubble bubble-two" />
          <span className="art-bubble bubble-three" />
          <div className="art-house">
            <div className="house-roof">
              <span className="roof-cap" />
            </div>
            <div className="house-wall">
              <div className="house-window window-left">
                <span className="window-glass" />
                <span className="window-shutter shutter-left" />
                <span className="window-shutter shutter-right" />
              </div>
              <div className="house-door">
                <span className="door-panel" />
                <span className="door-handle" />
              </div>
              <div className="house-window window-right">
                <span className="window-glass" />
                <span className="window-shutter shutter-left" />
                <span className="window-shutter shutter-right" />
              </div>
            </div>
            <div className="house-step" />
          </div>
          <span className="art-plant plant-left"><i /><i /><i /></span>
          <span className="art-plant plant-right"><i /><i /><i /></span>
          <span className="art-ground" />
          <div className="art-heart"><Heart size={16} fill="currentColor" /></div>
        </div>
      </section>

      <section className="actions-section scroll-reveal">
        <div className="section-heading">
          <div>
            <h2>{t("todayTasks")}</h2>
            <p>{t("dailyTasksHint")}</p>
          </div>
          <span className="section-sparkle"><Sparkles size={18} /></span>
        </div>
        <div className="quick-actions">
          {quickActions.map((item) => (
            <button
              key={item.action}
              className="btn btn-ghost quick-action"
              onClick={() => onAction(item.action)}
            >
              <span className={`quick-icon ${item.color}`}>{item.icon}</span>
              <span>{t(item.title)}</span>
              <ArrowRight className="quick-arrow" size={16} />
            </button>
          ))}
        </div>
      </section>

      <ProjectAssistant data={data} />

      <section className="home-highlights scroll-reveal">
        <div className="section-heading">
          <div>
            <h2>{t("projectHighlights")}</h2>
            <p>{t("projectHighlightsHint")}</p>
          </div>
        </div>
        <div className="home-highlights-grid">
          <article className="home-highlight panel">
            <span className="home-highlight-icon photo"><Camera size={19} /></span>
            <div>
              <span className="home-highlight-label">{t("sitePhotos")}</span>
              <strong>{data.photos.length}</strong>
              <p>{latestPhoto?.title ?? t("photosEmptyHint")}</p>
            </div>
          </article>
          <article className="home-highlight panel">
            <span className="home-highlight-icon update"><Construction size={19} /></span>
            <div>
              <span className="home-highlight-label">{t("siteUpdates")}</span>
              <strong>{data.updates.length}</strong>
              <p>
                {latestUpdate
                  ? `${latestUpdate.title} · ${latestUpdate.date}`
                  : t("updatesEmptyHint")}
              </p>
            </div>
          </article>
          <article className="home-highlight panel">
            <span className="home-highlight-icon place"><MapPin size={19} /></span>
            <div>
              <span className="home-highlight-label">{t("savedPlaces")}</span>
              <strong>{data.places.length}</strong>
              <p>{latestPlace?.name ?? t("placesEmpty")}</p>
            </div>
          </article>
        </div>
      </section>

      <section className="home-story-grid scroll-reveal">
        <div className="card panel home-updates-panel">
          <div className="panel-heading">
            <div>
              <h2>{t("homeUpdates")}</h2>
              <p>{data.projectName}</p>
            </div>
            <button className="round-add" onClick={() => onAction("update")} aria-label={t("addWorkUpdate")}>
              <Plus size={19} />
            </button>
          </div>
          {recentUpdates.length === 0 ? (
            <div className="home-story-empty">
              <span className="story-heart"><Heart size={22} /></span>
              <strong>{t("updatesEmptyTitle")}</strong>
              <p>{t("updatesEmptyHint")}</p>
              <button className="soft-action" onClick={() => onAction("update")}>
                <Plus size={17} /> {t("addWorkUpdate")}
              </button>
            </div>
          ) : (
            <div className="home-update-list">
              {recentUpdates.map((update, index) => (
                <article className="home-update" key={update.id}>
                  <span className={`update-heart heart-${index % 3}`}><Heart size={15} /></span>
                  <div>
                    <span className="update-meta">{t(update.stage as TranslationKey)} <i /> {update.date}</span>
                    <strong>{update.title}</strong>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="card panel site-dashboard-card">
          <div className="site-today">
            <div className="site-summary-label">
              <span className="site-icon"><HardHat size={20} /></span>
              <div>
                <p>{t("siteToday")}</p>
                <strong>{t("todaysLabor")}</strong>
              </div>
            </div>
            <div className="workers-summary">
              <strong>{data.workersToday === null ? "—" : data.workersToday}</strong>
              <span>{t("labor")}</span>
            </div>
            <button className="soft-action" onClick={() => onAction("attendance")}>
              <Plus size={17} /> {t("laborArrived")}
            </button>
          </div>

          <div className="site-photos">
            <div className="site-photo-heading">
              <div>
                <Heart size={16} />
                <strong>{t("sitePhotos")}</strong>
              </div>
              <button className="photo-add" onClick={() => onAction("photo")} aria-label={t("addPhoto")}>
                <Plus size={17} />
              </button>
            </div>
            {data.photos.length > 0 ? (
              <div className="home-photo-strip">
                {data.photos.slice(0, 2).map((photo) => {
                  const parsed = JSON.parse(photo) as { title: string; data: string };
                  return (
                    <button
                      type="button"
                      className="home-photo"
                      key={`${parsed.title}-${parsed.data.length}`}
                      onClick={() => onPhotoClick(parsed)}
                      aria-label={parsed.title}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={parsed.data} alt="" />
                      <span>{parsed.title}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button className="photo-empty" onClick={() => onAction("photo")}>
                <span className="photo-empty-icon"><Camera size={19} /></span>
                <span>{t("photosEmptyHint")}</span>
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function EmptyState({
  icon,
  title,
  text,
  onClick,
  buttonText,
  quiet = false,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
  buttonText: string;
  quiet?: boolean;
}) {
  return (
    <div className={`empty-state ${quiet ? "quiet" : ""}`}>
      <span className="empty-icon">{icon}</span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      <button className="empty-action" onClick={onClick}>
        <Plus size={16} /> {buttonText}
      </button>
    </div>
  );
}

function ContractorAdvances({
  data,
  t,
  today,
  onAction,
}: {
  data: ProjectState;
  t: Translate;
  today: string;
  onAction: (action: ModalAction) => void;
}) {
  const advance = latestContractorAdvance(data.contractorEntries, today);
  const hasOlderRecords = data.contractorLabour.length > 0 ||
    data.payments.some((payment) => payment.advance || payment.contractorLedger);
  return (
    <section className="panel contractor-advance-card">
      <div className="section-heading">
        <h2>{t("contractorAdvanceTitle")}</h2>
        <button type="button" className="outline-button" onClick={() => onAction("contractor")}>
          <Plus size={16} /> {t("contractorPayment")}
        </button>
      </div>
      {!advance ? (
        <p>{t("contractorNoAdvance")}</p>
      ) : (
        <div className="contractor-advance-row">
          <div>
            <strong>{t("contractorDisplayName")}</strong>
            <span>{t("contractorRecordedOn")}: {advance.date}</span>
          </div>
          <strong className="contractor-advance-amount">{formatMoney(advance.advance, data.language)}</strong>
          <button type="button" className="outline-button" onClick={() => onAction("contractor")}>
            {t("contractorUpdateAdvance")}
          </button>
        </div>
      )}
      {hasOlderRecords && <p className="field-hint">{t("contractorOldHint")}</p>}
    </section>
  );
}

function ExpensesPage({
  t,
  language,
  data,
  totalSpent,
  totalPaid,
  today,
  onAction,
  onEditPayment,
  onDeletePayment,
  balanceReviewNeeded,
  onDismissBalanceReview,
}: {
  t: Translate;
  language: Language;
  data: ProjectState;
  totalSpent: number;
  totalPaid: number;
  today: string;
  onAction: (action: ModalAction) => void;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (payment: Payment) => void;
  balanceReviewNeeded: boolean;
  onDismissBalanceReview: () => void;
}) {
  const [view, setView] = useState<"expenses" | "payments">("expenses");
  const contractorEntries = [...data.contractorEntries].sort((a, b) =>
    b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  return (
    <>
      <PageHeading
        eyebrow={data.projectName}
        title={view === "expenses" ? t("expenses") : t("payments")}
        detail={view === "expenses" ? t("noExpensesHint") : t("paymentHistory")}
        action={
          <button
            className="btn btn-primary primary-button"
            onClick={() => onAction(view === "expenses" ? "expense" : "payment")}
          >
            <Plus size={19} />
            {view === "expenses" ? t("addExpense") : t("givePayment")}
          </button>
        }
      />
      <div className="ledger-summary-grid">
        <MiniMetric label={t("amountSpentLabel")} value={totalSpent} language={language} />
        <MiniMetric label={t("amountPaidLabel")} value={totalPaid} language={language} />
      </div>
      <p className="field-hint">{t("expensePaymentHint")}</p>
      {balanceReviewNeeded && (
        <div className="panel balance-review" role="alert">
          <p>{t("reviewContractorBalance")}</p>
          <div className="payment-actions">
            <button type="button" className="outline-button" onClick={() => onAction("contractor")}>{t("contractorUpdateAdvance")}</button>
            <button type="button" className="outline-button" onClick={onDismissBalanceReview}>{t("dismiss")}</button>
          </div>
        </div>
      )}
      <ContractorAdvances data={data} t={t} today={today} onAction={onAction} />
      {(contractorEntries.length > 0 || data.contractorLabour.length > 0) && (
        <section className="panel contractor-history">
          {contractorEntries.length > 0 && (
            <>
              <h2>{t("contractorEntryHistory")}</h2>
              <div className="record-list">
                {contractorEntries.map((entry) => {
                  const payment = data.payments.find((item) => item.id === entry.paymentId);
                  return (
                    <div className="contractor-history-entry" key={entry.id}>
                      <strong>{t("contractorDisplayName")} · {entry.date}</strong>
                      {entry.person !== CONTRACTOR_NAME && <span>{t("contractorPreviouslyNamed")}: {entry.person}</span>}
                      {payment && <span>{t("contractorAmountGiven")}: {formatMoney(payment.amount, language)}</span>}
                      {entry.labourCount !== null && <span>{t("labourCount")}: {entry.labourCount}</span>}
                      {entry.workAmount !== null && <span>{t("contractorWorkAmountHistory")}: {formatMoney(entry.workAmount, language)}</span>}
                      {entry.description && <span>{entry.description}</span>}
                      <span>{t("contractorAdvanceTitle")}: {formatMoney(entry.advance, language)}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {data.contractorLabour.length > 0 && (
            <>
              <h2>{t("contractorPreviousWork")}</h2>
              <div className="record-list">
                {data.contractorLabour.map((entry) => (
                  <div className="contractor-history-entry" key={entry.id}>
                    <strong>{t("contractorDisplayName")} · {entry.date}</strong>
                    {entry.person !== CONTRACTOR_NAME && <span>{t("contractorPreviouslyNamed")}: {entry.person}</span>}
                    <span>{entry.description}</span>
                    <span>{t("labourCount")}: {entry.count} · {formatMoney(entry.amount, language)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}
      <div className="segmented-control">
        <button
          className={view === "expenses" ? "selected" : ""}
          onClick={() => setView("expenses")}
        >
          <ReceiptText size={17} /> {t("allExpenses")} ({data.expenses.length})
        </button>
        <button
          className={view === "payments" ? "selected" : ""}
          onClick={() => setView("payments")}
        >
          <Banknote size={17} /> {t("paymentHistory")} ({data.payments.length})
        </button>
      </div>
      <div className="panel full-panel">
        {view === "expenses" ? (
          data.expenses.length ? (
            <div className="record-list roomy">
              {data.expenses.map((expense) => (
                <ExpenseRow
                  key={expense.id}
                  expense={expense}
                  t={t}
                  language={language}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<ReceiptText size={22} />}
              title={t("noExpenses")}
              text={t("noExpensesHint")}
              onClick={() => onAction("expense")}
              buttonText={t("addExpense")}
            />
          )
        ) : data.payments.length ? (
          <div className="record-list roomy">
            {data.payments.map((payment) => (
              <div className="payment-record" key={payment.id}>
                <div className="record-row">
                  <span className="record-icon payment"><Banknote size={19} /></span>
                  <div className="record-copy">
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                      <strong>{payment.person}</strong>
                      {payment.advance && (
                        <span className="advance-badge">{t("legacyAdvanceLabel")}</span>
                      )}
                    </div>
                    <span>{t(payment.method as TranslationKey)} · {payment.date}</span>
                    {payment.payer && <span>{t("payer")}: {payment.payer}</span>}
                    {payment.description && (
                      <p className="payment-description">{payment.description}</p>
                    )}
                  </div>
                  <strong className="record-amount">{formatMoney(payment.amount, language)}</strong>
                </div>
                <div className="payment-actions">
                  <button type="button" className="outline-button" onClick={() => onEditPayment(payment)} aria-label={`${t("editPayment")}: ${payment.person}, ${formatMoney(payment.amount, language)}`}>
                    <Pencil size={16} /> {t("editPayment")}
                  </button>
                  <button type="button" className="outline-button" onClick={() => onDeletePayment(payment)} aria-label={`${t("deletePayment")}: ${payment.person}, ${formatMoney(payment.amount, language)}`}>
                    <Trash2 size={16} /> {t("deletePayment")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Banknote size={22} />}
            title={t("noPayments")}
            text={t("paymentHistory")}
            onClick={() => onAction("payment")}
            buttonText={t("givePayment")}
          />
        )}
      </div>
    </>
  );
}

function MiniMetric({
  label,
  value,
  language,
  warning,
}: {
  label: string;
  value: number;
  language: Language;
  warning?: boolean;
}) {
  return (
    <div className="mini-metric">
      <span>{label}</span>
      <strong className={warning ? "amount-warning" : ""}>
        <AnimatedNumber value={value} format={(number) => formatMoney(number, language)} />
      </strong>
    </div>
  );
}

function ExpenseRow({
  expense,
  t,
  language,
}: {
  expense: Expense;
  t: Translate;
  language: Language;
}) {
  return (
    <div className="record-row">
      <span className="record-icon expense"><ReceiptText size={19} /></span>
      <div className="record-copy">
        <strong>{expense.title}</strong>
        <span>
          {t(expense.category)}{expense.person ? ` · ${expense.person}` : ""} · {expense.date}
        </span>
      </div>
      <strong className="record-amount">{formatMoney(expense.amount, language)}</strong>
    </div>
  );
}

function WorkPage({
  t,
  language,
  data,
  onAction,
  onPhotoClick,
  onUpdateJourney,
}: {
  t: Translate;
  language: Language;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onPhotoClick: (photo: SavedPhoto) => void;
  onUpdateJourney: (journey: ConstructionStage[]) => void;
}) {
  const [view, setView] = useState<"journey" | "diary" | "report">("journey");
  const views: { id: typeof view; label: TranslationKey }[] = [
    { id: "journey", label: "ourHouse" },
    { id: "diary", label: "work" },
    { id: "report", label: "report" },
  ];

  return (
    <>
      <div className="segmented-control journey-tabs" aria-label={t("work")}>
        {views.map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "selected" : ""}
            onClick={() => setView(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      {view === "journey" && (
        <ConstructionJourney
          t={t}
          language={language}
          stages={data.journey}
          onChange={onUpdateJourney}
        />
      )}
      {view === "report" && (
        <WeeklyConstructionReport
          t={t}
          language={language}
          stages={data.journey}
          updates={data.updates}
          expenses={data.expenses}
          payments={data.payments}
        />
      )}
      {view === "diary" && (
        <WorkDiary
          t={t}
          data={data}
          onAction={onAction}
          onPhotoClick={onPhotoClick}
        />
      )}
    </>
  );
}

function WorkDiary({
  t,
  data,
  onAction,
  onPhotoClick,
}: {
  t: Translate;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onPhotoClick: (photo: SavedPhoto) => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow={data.projectName}
        title={t("work")}
        detail={t("workHint")}
        action={
          <button className="btn btn-primary primary-button" onClick={() => onAction("update")}>
            <Plus size={19} /> {t("addWorkUpdate")}
          </button>
        }
      />
      <div className="work-feature-card">
        <div className="work-feature-icon"><HardHat size={25} /></div>
        <div className="work-feature-copy">
          <span>{t("today")}</span>
          <h2>{t("todaysLabor")}</h2>
          <p>{t("workerCount")}</p>
        </div>
        <strong className="worker-count">
          {data.workersToday === null ? "—" : data.workersToday}
        </strong>
        <button className="btn btn-outline btn-primary primary-button secondary" onClick={() => onAction("attendance")}>
          <Plus size={18} /> {t("laborArrived")}
        </button>
      </div>
      <div className="panel full-panel work-record-panel">
        <div className="panel-heading">
          <div><h2>{t("latestUpdates")}</h2><p>{data.projectName}</p></div>
          <Construction size={21} className="heading-muted-icon" />
        </div>
        {data.updates.length ? (
          <div className="work-timeline">
            {data.updates.map((update) => (
              <div className="timeline-row" key={update.id}>
                <span className="timeline-marker" />
                <div className="timeline-content">
                  <span>{t(update.stage as TranslationKey)} · {update.date}</span>
                  <strong>{update.title}</strong>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Construction size={22} />}
            title={t("noWork")}
            text={t("workHint")}
            onClick={() => onAction("update")}
            buttonText={t("addWorkUpdate")}
          />
        )}
      </div>
      <div className="panel photos-panel">
        <div className="panel-heading">
          <div><h2>{t("photos")}</h2><p>{t("latestUpdates")}</p></div>
          <button className="round-add" onClick={() => onAction("photo")}><Plus size={19} /></button>
        </div>
        {data.photos.length ? (
          <div className="photo-grid">
            {data.photos.slice(0, 6).map((photo) => {
              const parsed = JSON.parse(photo) as { title: string; data: string };
              return (
                <button
                  type="button"
                  className="photo-card"
                  key={`${parsed.title}-${parsed.data.length}`}
                  onClick={() => onPhotoClick(parsed)}
                  aria-label={parsed.title}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={parsed.data} alt="" />
                  <span>{parsed.title}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="muted-paragraph">{t("noUpdates")}</p>
        )}
      </div>
    </>
  );
}

function MaterialsPage({
  t,
  data,
  onAction,
}: {
  t: Translate;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
}) {
  return (
    <>
      <PageHeading
        eyebrow={data.projectName}
        title={t("stock")}
        detail={t("noMaterials")}
        action={
          <button className="btn btn-primary primary-button" onClick={() => onAction("material")}>
            <Plus size={19} /> {t("materialArrived")}
          </button>
        }
      />
      <div className="material-note">
        <Package size={20} />
        <p>{t("materialRecordHint")}</p>
      </div>
      <div className="panel full-panel">
        {data.materials.length ? (
          <div className="record-list roomy">
            {data.materials.map((material) => (
              <div className="record-row" key={material.id}>
                {material.photo && (
                  <NextImage
                    className="material-thumbnail"
                    src={material.photo}
                    alt={material.name}
                    width={48}
                    height={48}
                    unoptimized
                  />
                )}
                <span className="record-icon material"><Package size={19} /></span>
                <div className="record-copy">
                  <strong>{material.name}</strong>
                  <span>{t("stockAdded")} · {material.date}</span>
                </div>
                <strong className="material-amount">
                  {material.quantity} <span>{t(material.unit as TranslationKey)}</span>
                </strong>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Package size={22} />}
            title={t("noMaterials")}
            text={t("stockAdded")}
            onClick={() => onAction("material")}
            buttonText={t("materialArrived")}
          />
        )}
      </div>
    </>
  );
}

function MorePage({
  t,
  language,
  data,
  onAction,
  onChangeLanguage,
  onChangeContacts,
  onChangePlaces,
  onChangeDocuments,
  publicSyncStatus,
  backgroundEnabled,
  backgroundError,
  onToggleBackground,
  darkTheme,
  themeError,
  onToggleTheme,
}: {
  t: Translate;
  language: Language;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onChangeLanguage: (language: Language) => void;
  onChangeContacts: (contacts: FamilyContact[]) => void;
  onChangePlaces: (places: SavedPlace[]) => void;
  onChangeDocuments: (documents: FamilyDocument[]) => void;
  publicSyncStatus: PublicSyncStatus;
  backgroundEnabled: boolean;
  backgroundError: boolean;
  onToggleBackground: () => void;
  darkTheme: boolean;
  themeError: boolean;
  onToggleTheme: () => void;
}) {
  const [section, setSection] = useState<
    "settings" | "contacts" | "map" | "documents" | "reports"
  >("settings");
  const secondary: {
    id: Exclude<typeof section, "settings">;
    label: TranslationKey;
    icon: ReactNode;
    detail: TranslationKey;
  }[] = [
    { id: "contacts", label: "contacts", icon: <Users size={20} />, detail: "contactDetail" },
    { id: "map", label: "map", icon: <MapPin size={20} />, detail: "mapDetail" },
    { id: "documents", label: "documents", icon: <FileText size={20} />, detail: "documentDetail" },
    { id: "reports", label: "reports", icon: <ClipboardList size={20} />, detail: "reportDetail" },
  ];

  if (section !== "settings") {
    const detailBySection: Record<Exclude<typeof section, "settings">, TranslationKey> = {
      contacts: "contactDetail",
      map: "mapDetail",
      documents: "documentDetail",
      reports: "reportDetail",
    };
    return (
      <>
        <PageHeading
          eyebrow={data.projectName}
          title={t(section)}
          detail={t(detailBySection[section])}
          action={
            <button className="outline-button" onClick={() => setSection("settings")}>
              <ArrowLeft size={17} /> {t("back")}
            </button>
          }
        />
        {section === "contacts" && (
          <ContactsModule
            t={t}
            contacts={data.contacts}
            onChange={onChangeContacts}
          />
        )}
        {section === "map" && (
          <PlacesModule t={t} places={data.places} onChange={onChangePlaces} />
        )}
        {section === "documents" && (
          <DocumentsModule
            t={t}
            documents={data.documents}
            onChange={onChangeDocuments}
          />
        )}
        {section === "reports" && (
          <FinancialReportsModule
            t={t}
            language={language}
            expenses={data.expenses}
            payments={data.payments}
          />
        )}
      </>
    );
  }

  return (
    <>
      <PageHeading
        eyebrow={data.projectName}
        title={t("more")}
        detail={projectDetails(data, t)}
      />
      <div className="panel settings-panel">
        <div className="settings-heading">
          <Settings size={20} />
          <div><h2>{t("settings")}</h2><p>{t("projectSettings")}</p></div>
        </div>
        <div className="project-details-card">
          <div className="project-details-logo"><BrandMark /></div>
          <div className="project-info">
            <strong>{data.projectName}</strong>
            <span>{data.city}</span>
            <span>{projectDetails(data, t)}</span>
          </div>
          <button className="outline-button" onClick={() => onAction("project")}>
            {t("editProject")}
          </button>
        </div>
        <div className="setting-row">
          <div><strong>{t("language")}</strong><span>{t("hindi")} / {t("english")}</span></div>
          <div className="language-options">
            <button className={language === "hi" ? "chosen" : ""} onClick={() => onChangeLanguage("hi")}>{t("hindi")}</button>
            <button className={language === "en" ? "chosen" : ""} onClick={() => onChangeLanguage("en")}>{t("english")}</button>
          </div>
        </div>
        <div className="setting-row">
          <div><strong>{t("colorTheme")}</strong><span>{t(darkTheme ? "darkTheme" : "lightTheme")}</span></div>
          <button className="outline-button" onClick={onToggleTheme} aria-label={t(darkTheme ? "useLightTheme" : "useDarkTheme")} aria-pressed={darkTheme}>
            {t(darkTheme ? "lightTheme" : "darkTheme")}
          </button>
        </div>
        {themeError && <p className="form-error" role="alert">{t("themeError")}</p>}
        <div className="setting-row">
          <div><strong>{t("animatedBackground")}</strong><span>{t(backgroundEnabled ? "backgroundOn" : "backgroundOff")}</span></div>
          <button className="outline-button" onClick={onToggleBackground} aria-pressed={backgroundEnabled}>
            {t(backgroundEnabled ? "backgroundOff" : "backgroundOn")}
          </button>
        </div>
        {backgroundError && <p className="form-error" role="alert">{t("backgroundError")}</p>}
        <div className="setting-row">
          <div><strong>{t("budget")}</strong><span>{data.budget === null ? t("budgetNotSet") : <AnimatedNumber value={data.budget} format={(number) => formatMoney(number, language)} />}</span></div>
          <button className="outline-button" onClick={() => onAction("budget")}>
            {data.budget === null ? t("setBudget") : t("editBudget")}
          </button>
        </div>
        {data.budgetHistory.length > 0 && (
          <div className="budget-history">
            <h3>{t("budgetChanges")}</h3>
            {data.budgetHistory.map((change) => (
              <div className="budget-history-row" key={change.id}>
                <span>{change.date} · {change.reason}</span>
                <strong>{formatMoney(change.amount, language)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
      <h2 className="subsection-title">{t("menu")}</h2>
      <div className="secondary-grid">
        {secondary.map((item) => (
          <button
            className="secondary-tile"
            key={item.label}
            onClick={() => setSection(item.id)}
          >
            <span className="secondary-icon">{item.icon}</span>
            <span className="secondary-tile-text">
              <strong>{t(item.label)}</strong>
              <span>{t(item.detail)}</span>
            </span>
            <ArrowRight size={17} className="secondary-tile-arrow" />
          </button>
        ))}
      </div>
      <div className="alert alert-warning public-data-warning" role="note">
        <CircleHelp size={19} />
        <div>
          <strong>{t("sharedDataTitle")}</strong>
          <p>{t("sharedDataWarning")}</p>
        </div>
      </div>
      {(publicSyncStatus === "error" ||
        publicSyncStatus === "unconfigured" ||
        publicSyncStatus === "setup-needed") && (
        <div className="alert alert-error sync-setup-warning" role="alert">
          <CircleHelp size={19} />
          <p>{t("sharedSyncSetupHint")}</p>
        </div>
      )}
    </>
  );
}

function PaymentDeleteModal({
  t,
  payment,
  language,
  linked,
  onClose,
  onConfirm,
}: {
  t: Translate;
  payment: Payment | undefined;
  language: Language;
  linked: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  useDialogFocus(dialogRef, true, onClose);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} className="modal-card" role="dialog" aria-modal="true" aria-labelledby="delete-payment-title" aria-describedby="delete-payment-description" tabIndex={-1}>
        <div className="modal-heading">
          <div><h2 id="delete-payment-title">{t("deletePayment")}</h2></div>
          <button type="button" className="modal-close" onClick={onClose} aria-label={t("close")}><X size={20} /></button>
        </div>
        <div className="modal-form">
          {payment ? (
            <>
              <p><strong>{payment.person} · {formatMoney(payment.amount, language)} · {payment.date}</strong></p>
              <p id="delete-payment-description">{t(linked ? "deleteLinkedPaymentConfirm" : "deletePaymentConfirm")}</p>
            </>
          ) : <p id="delete-payment-description" role="alert">{t("paymentNoLongerExists")}</p>}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose}>{t("cancel")}</button>
            <button type="button" className="btn btn-primary primary-button" disabled={!payment} onClick={onConfirm}>
              <Trash2 size={18} /> {t("deletePayment")}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function PayerField({ t, required, initial = "" }: { t: Translate; required: boolean; initial?: string }) {
  const [choice, setChoice] = useState(
    initial && !["Ak", "Varun", "Shivam"].includes(initial) ? "__other__" : initial,
  );
  return (
    <>
      <label className="field">
        <span>{required ? t("payer") : t("payerOptional")}</span>
        <select name="payerChoice" value={choice} onChange={(event) => setChoice(event.target.value)} required={required}>
          <option value="">{t("payerSelect")}</option>
          <option value="Ak">{t("payerAk")}</option>
          <option value="Varun">{t("payerVarun")}</option>
          <option value="Shivam">{t("payerShivam")}</option>
          <option value="__other__">{t("other")}</option>
        </select>
      </label>
      {choice === "__other__" && (
        <label className="field">
          <span>{t("payerOtherName")}</span>
          <input name="payerOther" type="text" maxLength={200} defaultValue={["Ak", "Varun", "Shivam"].includes(initial) ? "" : initial} required />
        </label>
      )}
    </>
  );
}

function ActionModal({
  action,
  t,
  data,
  editingPayment,
  paymentChanged,
  busy,
  error,
  onSubmit,
  onAction,
  onClose,
}: {
  action: Exclude<ModalAction, null>;
  t: Translate;
  data: ProjectState;
  editingPayment?: Payment;
  paymentChanged: boolean;
  busy: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onAction: (action: ModalAction) => void;
  onClose: () => void;
}) {
  const [contractorPaid, setContractorPaid] = useState("");
  const dialogRef = useRef<HTMLElement>(null);
  useDialogFocus(dialogRef, true, onClose);
  const titleByAction: Record<Exclude<ModalAction, null>, TranslationKey> = {
    expense: "addExpense",
    payment: "givePayment",
    editPayment: "editPayment",
    contractor: "contractorPayment",
    attendance: "laborArrived",
    material: "materialArrived",
    update: "addWorkUpdate",
    budget: data.budget === null ? "setBudget" : "editBudget",
    photo: "addPhoto",
    place: "addPlace",
    project: "editProject",
  };
  const titleField = (label: string, name = "title", placeholder = "") => (
    <label className="field">
      <span>{label}</span>
      <input name={name} type="text" placeholder={placeholder} required />
    </label>
  );
  const dateField = (limitToToday = false, initial?: string) => (
    <label className="field">
      <span>{t("date")}</span>
      <input name="date" type="date" defaultValue={initial ?? todayValue()} max={limitToToday ? todayValue() : undefined} required />
    </label>
  );
  const amountField = (initial?: number) => (
    <label className="field">
      <span>{t("amount")} <em>*</em></span>
      <div className="amount-input">
        <span>₹</span>
        <input
          name="amount"
          type="number"
          min="0.01"
          step="0.01"
          defaultValue={initial ?? ""}
          placeholder="0"
          required
          inputMode="decimal"
        />
      </div>
    </label>
  );
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1}>
        <div className="modal-heading">
          <div>
            <span className="modal-icon">
              {action === "expense" ? <ReceiptText size={21} /> :
                action === "payment" || action === "editPayment" || action === "contractor" ? <Banknote size={21} /> :
                  action === "attendance" ? <HardHat size={21} /> :
                    action === "material" ? <Package size={21} /> :
                      action === "photo" ? <Camera size={21} /> :
                        action === "place" ? <MapPin size={21} /> : <Construction size={21} />}
            </span>
            <h2 id="modal-title">{t(titleByAction[action])}</h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label={t("close")}><X size={20} /></button>
        </div>
        <form className="modal-form" onSubmit={onSubmit}>
          {action === "expense" && (
            <>
              <p className="field-hint">{t("expenseEntryHint")}</p>
              {titleField(t("title"), "title", t("cement"))}
              {amountField()}
              <label className="field">
                <span>{t("category")}</span>
                <select name="category" defaultValue="miscellaneous">
                  {expenseCategories.map((category) => <option key={category} value={category}>{t(category)}</option>)}
                </select>
              </label>
              {titleField(t("person"), "person", t("contractor"))}
              {dateField()}
            </>
          )}
          {(action === "payment" || (action === "editPayment" && editingPayment)) && (
            <>
              <p className="field-hint">{t("paymentEntryHint")}</p>
              {action === "payment" ? (
                <>
                  <p className="field-hint">{t("contractorGoToForm")}</p>
                  <button type="button" className="outline-button" onClick={() => onAction("contractor")}>
                    {t("contractorPayment")}
                  </button>
                </>
              ) : editingPayment && data.contractorEntries.some((entry) => entry.paymentId === editingPayment.id) && (
                <p className="field-hint">{t("linkedPaymentEditHint")}</p>
              )}
              <label className="field">
                <span>{t("paidTo")}</span>
                <input name="title" type="text" defaultValue={editingPayment?.person} required />
              </label>
              <PayerField t={t} required={action === "payment"} initial={editingPayment?.payer} />
              {amountField(editingPayment?.amount)}
              <label className="field">
                <span>{t("recordDescription")}</span>
                <textarea name="description" rows={2} defaultValue={editingPayment?.description} />
              </label>
              <label className="field">
                <span>{t("paymentMethod")}</span>
                <select name="method" defaultValue={editingPayment?.method ?? "upi"}>
                  {editingPayment && !["cash", "upi", "bank", "cheque", "other"].includes(editingPayment.method) && (
                    <option value={editingPayment.method}>{editingPayment.method}</option>
                  )}
                  {(["cash", "upi", "bank", "cheque", "other"] as const).map((method) => (
                    <option key={method} value={method}>{t(method)}</option>
                  ))}
                </select>
              </label>
              {dateField(false, editingPayment?.date)}
            </>
          )}
          {action === "editPayment" && !editingPayment && <p className="form-error" role="alert">{t("paymentNoLongerExists")}</p>}
          {action === "editPayment" && paymentChanged && <p className="form-error" role="alert">{t("paymentChangedElsewhere")}</p>}
          {action === "contractor" && (
            <>
              <p className="field-hint">{t("contractorFixedName")}</p>
              <label className="field">
                <span>{t("contractorPaidNow")}</span>
                <input name="amount" type="number" min="0" step="0.01" value={contractorPaid} onChange={(event) => setContractorPaid(event.target.value)} placeholder={t("enterMoney")} inputMode="decimal" />
              </label>
              <PayerField t={t} required={false} />
              <p className="field-hint">{t("payerContractorHint")}</p>
              {Number(contractorPaid) > 0 && (
                <label className="field">
                  <span>{t("paymentMethod")}</span>
                  <select name="method" defaultValue="upi">
                    {(["cash", "upi", "bank", "cheque", "other"] as const).map((method) => (
                      <option key={method} value={method}>{t(method)}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                <span>{t("contractorLabourOptional")}</span>
                <input name="labourCount" type="number" min="0" step="1" placeholder={t("enterLabourCount")} inputMode="numeric" />
              </label>
              <label className="field">
                <span>{t("contractorWorkAmount")}</span>
                <input name="workAmount" type="number" min="0" step="0.01" placeholder={t("enterMoney")} inputMode="decimal" />
              </label>
              <label className="field">
                <span>{t("contractorWorkNote")}</span>
                <input name="description" type="text" placeholder={t("enterWorkNote")} />
              </label>
              <label className="field">
                <span>{t("contractorAdvanceNow")}</span>
                <input name="advanceAmount" type="number" min="0" step="0.01" placeholder={t("enterMoney")} inputMode="decimal" required />
              </label>
              <p className="field-hint">{t("contractorAdvanceHint")}</p>
              {dateField(true)}
              <p className="field-hint">{t("contractorRecordHint")}</p>
            </>
          )}
          {action === "attendance" && (
            <label className="field">
              <span>{t("workerCount")} <em>*</em></span>
              <input name="count" type="number" min="0" step="1" defaultValue={data.workersToday ?? ""} placeholder="0" required inputMode="numeric" />
            </label>
          )}
          {action === "material" && (
            <>
              {titleField(t("materialName"), "title", t("cement"))}
              <div className="field-row">
                <label className="field">
                  <span>{t("quantity")} <em>*</em></span>
                  <input name="quantity" type="number" min="0.01" step="any" placeholder="0" required inputMode="decimal" />
                </label>
                <label className="field">
                  <span>{t("unit")}</span>
                  <select name="unit" defaultValue="bags">
                    {materialUnits.map((unit) => <option key={unit} value={unit}>{t(unit)}</option>)}
                  </select>
                </label>
              </div>
              {dateField()}
              <label className="field">
                <span>{t("materialPhotoLabel")}</span>
                <input name="photo" type="file" accept="image/*" />
              </label>
              <p className="field-hint">{t("photoSaveHint")}</p>
            </>
          )}
          {action === "update" && (
            <>
              {titleField(t("updateTitle"), "title")}
              <label className="field">
                <span>{t("stage")}</span>
                <select name="stage" defaultValue="otherStage">
                  {(["foundation", "structure", "brickwork", "finishing", "otherStage"] as const).map((stage) => <option key={stage} value={stage}>{t(stage)}</option>)}
                </select>
              </label>
              {dateField()}
            </>
          )}
          {action === "budget" && (
            <>
              {amountField(data.budget ?? undefined)}
              <label className="field">
                <span>{t("budgetReason")} <em>*</em></span>
                <textarea name="reason" rows={3} defaultValue={data.budgetReason} placeholder={t("budgetReasonRequired")} required />
              </label>
              {data.budget !== null && <p className="field-hint">{t("budgetChangedHint")}</p>}
            </>
          )}
          {action === "photo" && (
            <>
              {titleField(t("photoName"), "title")}
              <label className="field">
                <span>{t("photos")}</span>
                <input name="photo" type="file" accept="image/*" required />
              </label>
              <p className="field-hint">{t("photoSaveHint")}</p>
            </>
          )}
          {action === "place" && (
            <>
              {titleField(t("locationName"), "title", data.city)}
              <label className="field">
                <span>{t("placeAddress")}</span>
                <input name="address" type="text" />
              </label>
              <p className="field-hint">{t("locationSaveHint")}</p>
            </>
          )}
          {action === "project" && (
            <>
              <label className="field">
                <span>{t("projectName")} <em>*</em></span>
                <input name="projectName" type="text" defaultValue={data.projectName} required />
              </label>
              <label className="field">
                <span>{t("city")} <em>*</em></span>
                <input name="city" type="text" defaultValue={data.city} required />
              </label>
              <label className="field">
                <span>{t("plotSize")} <em>*</em></span>
                <input name="plotSize" type="text" defaultValue={data.plotSize} required />
              </label>
              <label className="field">
                <span>{t("orientation")}</span>
                <select name="orientation" defaultValue={data.orientation}>
                  <option value="north">{t("northFacing")}</option>
                  <option value="other">{t("other")}</option>
                </select>
              </label>
              <label className="field">
                <span>{t("constructionType")}</span>
                <select name="constructionType" defaultValue={data.constructionType}>
                  <option value="gPlusOne">{t("gPlusOne")}</option>
                  <option value="other">{t("other")}</option>
                </select>
              </label>
            </>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose}>{t("cancel")}</button>
            <button type="submit" className="btn btn-primary primary-button" disabled={busy || (action === "editPayment" && (!editingPayment || paymentChanged))}>
              <Check size={18} /> {busy ? t("saving") : t("save")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
