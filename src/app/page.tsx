"use client";

import NextImage from "next/image";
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
  MapPin,
  Menu,
  Package,
  Plus,
  ReceiptText,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import {
  ChangeEvent,
  FormEvent,
  ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Language, TranslationKey, translations } from "@/lib/translations";
import {
  ConstructionStage,
  createInitialJourney,
} from "@/lib/construction-journey";
import {
  Category,
  Expense,
  FamilyMember,
  Material,
  Payment,
  ProjectState,
  STORAGE_KEY,
  WorkUpdate,
  createInitialProjectState,
} from "@/lib/project-state";
import {
  ConstructionJourney,
  ConstructionGuide,
  WeeklyConstructionReport,
} from "@/app/components/construction-journey";
import { CloudAccess } from "@/app/components/cloud-access";
import { CloudBackup } from "@/app/components/cloud-backup";
import {
  ContactsModule,
  DocumentsModule,
  FinancialReportsModule,
  PlacesModule,
} from "@/app/components/family-modules";
import {
  FamilyContact,
  FamilyDocument,
  SavedPlace,
  normalizePlaces,
} from "@/lib/family-records";

type MainTab = "home" | "expenses" | "work" | "materials" | "more";
type ModalAction =
  | "expense"
  | "payment"
  | "attendance"
  | "material"
  | "update"
  | "budget"
  | "photo"
  | "place"
  | "project"
  | null;

const familyRelationLabels: Record<FamilyMember["relation"], TranslationKey> = {
  self: "familyYou",
  brother: "familyBrother",
  sisterInLaw: "familySisterInLaw",
  mother: "familyMother",
  father: "familyFather",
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
    maximumFractionDigits: 0,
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

export default function HomePage() {
  const [data, setData] = useState<ProjectState>(createInitialProjectState);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<MainTab>("home");
  const [todayLabel, setTodayLabel] = useState("");
  const [modal, setModal] = useState<ModalAction>(null);
  const [toast, setToast] = useState("");
  const [formError, setFormError] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [familyPhotoBusy, setFamilyPhotoBusy] = useState(false);

  const language = data.language;
  const t = (key: TranslationKey) => translations[language][key];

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
            payments: parsed.payments ?? [],
            materials: parsed.materials ?? [],
            updates: parsed.updates ?? [],
            places: normalizePlaces(parsed.places),
            photos: parsed.photos ?? [],
            familyMembers: parsed.familyMembers ?? initialState.familyMembers,
            familyPhoto: parsed.familyPhoto ?? null,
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
        setTodayLabel(formatToday(savedLanguage));
        setReady(true);
      }
    }, 0);

    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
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
    return () => window.clearTimeout(timer);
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
  const outstanding = Math.max(totalSpent - totalPaid, 0);
  const advance = Math.max(totalPaid - totalSpent, 0);

  const openAction = (action: ModalAction) => {
    setFormError("");
    setModal(action);
  };

  const addRecord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    const values = new FormData(event.currentTarget);
    const amount = Number(values.get("amount"));
    const title = String(values.get("title") ?? "").trim();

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
    } else if (modal === "payment") {
      if (!title) return setFormError(t("titleRequired"));
      if (!Number.isFinite(amount) || amount <= 0)
        return setFormError(t("amountRequired"));
      const record: Payment = {
        id: crypto.randomUUID(),
        person: title,
        amount,
        method: String(values.get("method") ?? "cash"),
        date: String(values.get("date") || todayValue()),
      };
      setData((current) => ({
        ...current,
        payments: [record, ...current.payments],
      }));
      setToast(t("paymentSaved"));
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
      const latitudeText = String(values.get("latitude") ?? "").trim();
      const longitudeText = String(values.get("longitude") ?? "").trim();
      const latitude = latitudeText ? Number(latitudeText) : null;
      const longitude = longitudeText ? Number(longitudeText) : null;
      if (
        (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
        (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) ||
        ((latitude === null) !== (longitude === null))
      ) {
        return setFormError(t("coordinatesError"));
      }
      const record: SavedPlace = {
        id: crypto.randomUUID(),
        name: title,
        address: String(values.get("address") ?? "").trim(),
        latitude,
        longitude,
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

  const saveFamilyPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setToast(t("photoTypeError"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setToast(t("photoSizeError"));
      return;
    }

    setFamilyPhotoBusy(true);
    try {
      const photo = await resizeImage(file);
      setData((current) => ({ ...current, familyPhoto: photo }));
      setToast(t("familyPhotoSaved"));
    } catch (error) {
      console.error("Could not read the selected family photo.", error);
      setToast(
        error instanceof Error && error.message === "Resized image is too large."
          ? t("photoResizeError")
          : t("photoReadError"),
      );
    } finally {
      setFamilyPhotoBusy(false);
    }
  };

  const removeFamilyPhoto = () => {
    if (!window.confirm(t("familyPhotoRemoveConfirm"))) return;
    setData((current) => ({ ...current, familyPhoto: null }));
    setToast(t("familyPhotoRemoved"));
  };

  const changeTab = (next: MainTab) => {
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
    <main className="app-shell" data-theme="svar">
      <div className="ambient-wallpaper" aria-hidden="true">
        <span className="ambient-glow glow-warm" />
        <span className="ambient-glow glow-green" />
        <span className="ambient-glow glow-sky" />
        <span className="ambient-ring ring-one" />
        <span className="ambient-ring ring-two" />
        <span className="ambient-speck speck-one" />
        <span className="ambient-speck speck-two" />
        <span className="ambient-speck speck-three" />
      </div>
      <aside className="sidebar">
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
              onClick={() => changeTab(item.id)}
            >
              {item.icon}
              <span>{t(item.label)}</span>
              {tab === item.id && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="family-card">
            <div className="family-icon">
              <Users size={18} />
            </div>
            <div>
              <strong>{t("familyManaged")}</strong>
              <span>{projectDetails(data, t)}</span>
            </div>
          </div>
          <button className="settings-link" onClick={() => changeTab("more")}>
            <Settings size={19} />
            <span>{t("settings")}</span>
          </button>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button
            className="mobile-brand"
            onClick={() => changeTab("home")}
            aria-label={t("home")}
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
            <button
              className="btn btn-ghost language-toggle"
              onClick={() => {
                const nextLanguage = language === "hi" ? "en" : "hi";
                setData((current) => ({ ...current, language: nextLanguage }));
                setTodayLabel(formatToday(nextLanguage));
              }}
              aria-label={t("language")}
            >
              {language === "hi" ? t("hindi") : t("english")}
              <ChevronDown size={15} />
            </button>
          </div>
        </header>

        <div className="page-content">
          {tab === "home" && (
            <HomeDashboard
              t={t}
              todayLabel={todayLabel}
              data={data}
              onAction={openAction}
              onFamilyPhotoChange={saveFamilyPhoto}
              onFamilyPhotoRemove={removeFamilyPhoto}
              familyPhotoBusy={familyPhotoBusy}
            />
          )}
          {tab === "expenses" && (
            <ExpensesPage
              t={t}
              language={language}
              data={data}
              totalSpent={totalSpent}
              totalPaid={totalPaid}
              outstanding={outstanding}
              advance={advance}
              onAction={openAction}
            />
          )}
          {tab === "work" && (
            <WorkPage
              t={t}
              language={language}
              data={data}
              onAction={openAction}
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
              onCloudLink={(projectId, revision) =>
                setData((current) => ({
                  ...current,
                  cloudProjectId: projectId,
                  cloudRevision: revision,
                }))
              }
              onRestore={(restoredState) => {
                setData(restoredState);
                setTodayLabel(formatToday(restoredState.language));
              }}
            />
          )}
        </div>
      </section>

      <nav className="mobile-nav" aria-label={t("menu")}>
        {tabItems.map((item) => (
          <button
            key={item.id}
            className={`btn btn-ghost ${tab === item.id ? "active" : ""}`}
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
          busy={formBusy}
          error={formError}
          onSubmit={modal === "photo" ? savePhoto : addRecord}
          onClose={() => {
            setModal(null);
            setFormError("");
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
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
  data,
  onAction,
  onFamilyPhotoChange,
  onFamilyPhotoRemove,
  familyPhotoBusy,
}: {
  t: Translate;
  todayLabel: string;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onFamilyPhotoChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onFamilyPhotoRemove: () => void;
  familyPhotoBusy: boolean;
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

  return (
    <>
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

      <section className="actions-section">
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

      <section className="home-story-grid">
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

        <div className="card panel family-corner-panel">
          <div className="family-roster">
            <div className="family-portrait-row">
              <div className={`family-portrait ${data.familyPhoto ? "has-photo" : ""}`}>
                {data.familyPhoto ? (
                  <NextImage
                    src={data.familyPhoto}
                    alt={t("familyRoster")}
                    width={76}
                    height={76}
                    unoptimized
                  />
                ) : (
                  <span><Heart size={25} fill="currentColor" /></span>
                )}
              </div>
              <div className="family-portrait-copy">
                <strong>{t("familyRoster")}</strong>
                <p>{t("familyRosterHint")}</p>
                <label className="btn btn-sm btn-outline btn-primary family-photo-upload">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={onFamilyPhotoChange}
                    disabled={familyPhotoBusy}
                  />
                  <Camera size={15} />
                  {familyPhotoBusy
                    ? t("familyPhotoBusy")
                    : t(data.familyPhoto ? "changeFamilyPhoto" : "addFamilyPhoto")}
                </label>
              </div>
              {data.familyPhoto && (
                <button
                  className="family-photo-remove"
                  onClick={onFamilyPhotoRemove}
                  aria-label={t("removeFamilyPhoto")}
                  title={t("removeFamilyPhoto")}
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <div className="family-member-list">
              {data.familyMembers.map((member) => (
                <div className="family-member-chip" key={member.id}>
                  <span>{member.name.charAt(0)}</span>
                  <div>
                    <strong>{member.name}</strong>
                    <small>{t(familyRelationLabels[member.relation])}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="family-today">
            <div className="family-corner-title">
              <span className="family-icon"><HardHat size={20} /></span>
              <div>
                <p>{t("familyCorner")}</p>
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

          <div className="family-photo-section">
            <div className="family-photo-heading">
              <div>
                <Heart size={16} />
                <strong>{t("familyPhotos")}</strong>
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
                    <div className="home-photo" key={`${parsed.title}-${parsed.data.length}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={parsed.data} alt={parsed.title} />
                      <span>{parsed.title}</span>
                    </div>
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

function ExpensesPage({
  t,
  language,
  data,
  totalSpent,
  totalPaid,
  outstanding,
  advance,
  onAction,
}: {
  t: Translate;
  language: Language;
  data: ProjectState;
  totalSpent: number;
  totalPaid: number;
  outstanding: number;
  advance: number;
  onAction: (action: ModalAction) => void;
}) {
  const [view, setView] = useState<"expenses" | "payments">("expenses");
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
        <MiniMetric label={t("amountSpentLabel")} value={formatMoney(totalSpent, language)} />
        <MiniMetric label={t("amountPaidLabel")} value={formatMoney(totalPaid, language)} />
        <MiniMetric
          label={outstanding > 0 ? t("outstanding") : t("advance")}
          value={formatMoney(outstanding || advance, language)}
          warning={outstanding > 0}
        />
      </div>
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
              <div className="record-row" key={payment.id}>
                <span className="record-icon payment"><Banknote size={19} /></span>
                <div className="record-copy">
                  <strong>{payment.person}</strong>
                  <span>{t(payment.method as TranslationKey)} · {payment.date}</span>
                </div>
                <strong className="record-amount">{formatMoney(payment.amount, language)}</strong>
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
      <div className="helper-note">
        <CircleHelp size={18} />
        <span>{t("expensePaymentHint")}</span>
      </div>
    </>
  );
}

function MiniMetric({
  label,
  value,
  warning,
}: {
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div className="mini-metric">
      <span>{label}</span>
      <strong className={warning ? "amount-warning" : ""}>{value}</strong>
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
  onUpdateJourney,
}: {
  t: Translate;
  language: Language;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onUpdateJourney: (journey: ConstructionStage[]) => void;
}) {
  const [view, setView] = useState<"journey" | "diary" | "report" | "guide">("journey");
  const views: { id: typeof view; label: TranslationKey }[] = [
    { id: "journey", label: "ourHouse" },
    { id: "diary", label: "work" },
    { id: "report", label: "report" },
    { id: "guide", label: "guide" },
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
      {view === "guide" && <ConstructionGuide t={t} language={language} />}
      {view === "diary" && (
        <WorkDiary t={t} data={data} onAction={onAction} />
      )}
    </>
  );
}

function WorkDiary({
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
                <div className="photo-card" key={`${parsed.title}-${parsed.data.length}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={parsed.data} alt={parsed.title} />
                  <span>{parsed.title}</span>
                </div>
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
  onCloudLink,
  onRestore,
}: {
  t: Translate;
  language: Language;
  data: ProjectState;
  onAction: (action: ModalAction) => void;
  onChangeLanguage: (language: Language) => void;
  onChangeContacts: (contacts: FamilyContact[]) => void;
  onChangePlaces: (places: SavedPlace[]) => void;
  onChangeDocuments: (documents: FamilyDocument[]) => void;
  onCloudLink: (projectId: string, revision: number) => void;
  onRestore: (state: ProjectState) => void;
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
          <div><strong>{t("budget")}</strong><span>{data.budget === null ? t("budgetNotSet") : formatMoney(data.budget, language)}</span></div>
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
      <div className="privacy-note">
        <CircleHelp size={19} />
        <p>{t("offlineSaveNote")}</p>
      </div>
      <CloudAccess t={t} />
      <CloudBackup
        t={t}
        state={data}
        onCloudLink={onCloudLink}
        onRestore={onRestore}
      />
    </>
  );
}

function ActionModal({
  action,
  t,
  data,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  action: Exclude<ModalAction, null>;
  t: Translate;
  data: ProjectState;
  busy: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const titleByAction: Record<Exclude<ModalAction, null>, TranslationKey> = {
    expense: "addExpense",
    payment: "givePayment",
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
  const dateField = () => (
    <label className="field">
      <span>{t("date")}</span>
      <input name="date" type="date" defaultValue={todayValue()} />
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
          min="1"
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
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div>
            <span className="modal-icon">
              {action === "expense" ? <ReceiptText size={21} /> :
                action === "payment" ? <Banknote size={21} /> :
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
          {action === "payment" && (
            <>
              {titleField(t("person"), "title", t("contractor"))}
              {amountField()}
              <label className="field">
                <span>{t("paymentMethod")}</span>
                <select name="method" defaultValue="upi">
                  {(["cash", "upi", "bank", "cheque", "other"] as const).map((method) => (
                    <option key={method} value={method}>{t(method)}</option>
                  ))}
                </select>
              </label>
              {dateField()}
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
              <div className="field-row">
                <label className="field">
                  <span>{t("latitude")}</span>
                  <input name="latitude" type="number" min="-90" max="90" step="any" inputMode="decimal" />
                </label>
                <label className="field">
                  <span>{t("longitude")}</span>
                  <input name="longitude" type="number" min="-180" max="180" step="any" inputMode="decimal" />
                </label>
              </div>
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
            <button type="submit" className="btn btn-primary primary-button" disabled={busy}>
              <Check size={18} /> {busy ? t("saving") : t("save")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
