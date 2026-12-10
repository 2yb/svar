"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  HardHat,
  Plus,
  Printer,
  Ruler,
  Sparkles,
} from "lucide-react";
import {
  ConstructionActivity,
  ConstructionStage,
  ConstructionStatus,
  ProgressUpdate,
  VerificationStatus,
  createInitialJourney,
  getActivityProgress,
  getActivityStatusCounts,
  getOverallPhysicalProgress,
  getStageProgress,
  getStageStatus,
} from "@/lib/construction-journey";
import {
  ConstructionGuideResponse,
  constructionGuideResponseSchema,
} from "@/lib/construction-guide";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Language, TranslationKey } from "@/lib/translations";
import AnimatedNumber from "@/app/components/animated-number";

type Translate = (key: TranslationKey) => string;

type ExpenseRecord = { amount: number; date: string; title: string };
type PaymentRecord = { amount: number; date: string; person: string };

const statusKeys: Record<ConstructionStatus, TranslationKey> = {
  not_started: "notStarted",
  in_progress: "inProgress",
  completed: "completed",
  needs_check: "needsCheck",
  paused: "paused",
  not_applicable: "notApplicable",
};

const verificationKeys: Record<VerificationStatus, TranslationKey> = {
  unverified: "unverified",
  pending: "verificationPending",
  verified: "verified",
};

const statusValues: ConstructionStatus[] = [
  "not_started",
  "in_progress",
  "completed",
  "needs_check",
  "paused",
  "not_applicable",
];

const todayValue = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const optionalNumber = (value: FormDataEntryValue | null) => {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : Number.NaN;
};

function stageName(stage: ConstructionStage, language: Language) {
  return language === "hi" ? stage.nameHi : stage.nameEn;
}

function activityName(activity: ConstructionActivity, language: Language) {
  return language === "hi" ? activity.nameHi : activity.nameEn;
}

function createEmptyActivity(
  nameHi: string,
  nameEn: string,
): ConstructionActivity {
  return {
    id: `custom-${crypto.randomUUID()}`,
    nameHi,
    nameEn,
    explanationHi: `${nameHi} के लिए मंजूर नक्शे और जिम्मेदार व्यक्ति की सलाह मानें।`,
    explanationEn: `Follow the approved drawings and the responsible professional's advice for ${nameEn}.`,
    whyHi: "",
    whyEn: "",
    importance: "normal",
    status: "not_started",
    notApplicableReason: "",
    unit: null,
    plannedQuantity: null,
    completedQuantity: null,
    weight: null,
    plannedStartDate: null,
    actualStartDate: null,
    plannedEndDate: null,
    actualEndDate: null,
    responsiblePerson: "",
    relatedExpenseIds: [],
    relatedMaterialIds: [],
    photoIds: [],
    notes: "",
    verificationStatus: "unverified",
    verifiedBy: null,
    verifiedAt: null,
    updates: [],
    quantityRevisionReason: null,
  };
}

export function ConstructionJourney({
  t,
  language,
  stages,
  onChange,
}: {
  t: Translate;
  language: Language;
  stages: ConstructionStage[];
  onChange: (stages: ConstructionStage[]) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addingStage, setAddingStage] = useState(false);
  const [message, setMessage] = useState("");
  const selected = stages.find((stage) => stage.id === selectedId);
  const overall = getOverallPhysicalProgress(stages);
  const counts = getActivityStatusCounts(
    stages.flatMap((stage) => stage.activities),
  );
  const verified = overall.percent !== null && overall.verified;

  const reorder = (stageId: string, direction: -1 | 1) => {
    const index = stages.findIndex((stage) => stage.id === stageId);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= stages.length) return;
    const next = [...stages];
    [next[index], next[destination]] = [next[destination], next[index]];
    onChange(next.map((stage, stageIndex) => ({ ...stage, sequence: stageIndex + 1 })));
  };

  const addStage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const nameHi = String(values.get("nameHi") ?? "").trim();
    const nameEn = String(values.get("nameEn") ?? "").trim();
    if (!nameHi || !nameEn) return;
    const blankStage = createInitialJourney()[0];
    const stage: ConstructionStage = {
      ...blankStage,
      id: `custom-${crypto.randomUUID()}`,
      templateId: null,
      nameHi,
      nameEn,
      descriptionHi: "",
      descriptionEn: "",
      whyHi: "",
      whyEn: "",
      sequence: stages.length + 1,
      familyQuestionsHi: [],
      familyQuestionsEn: [],
      engineerCheckRequired: false,
      activities: [],
    };
    onChange([...stages, stage]);
    setSelectedId(stage.id);
    setAddingStage(false);
    setMessage(t("activitySaved"));
  };

  const saveStage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const values = new FormData(event.currentTarget);
    const weight = optionalNumber(values.get("weight"));
    const applicable = values.get("isApplicable") === "on";
    const notApplicableReason = String(values.get("notApplicableReason") ?? "").trim();
    if (weight !== null && (!Number.isFinite(weight) || weight <= 0)) {
      setMessage(t("activityReasonRequired"));
      return;
    }
    if (!applicable && !notApplicableReason) {
      setMessage(t("activityReasonRequired"));
      return;
    }
    onChange(stages.map((stage) =>
      stage.id === selected.id
        ? {
            ...stage,
            weight,
            isApplicable: applicable,
            notApplicableReason,
            plannedStartDate: String(values.get("plannedStartDate") || "") || null,
            actualStartDate: String(values.get("actualStartDate") || "") || null,
            plannedEndDate: String(values.get("plannedEndDate") || "") || null,
            actualEndDate: String(values.get("actualEndDate") || "") || null,
          }
        : stage,
    ));
    setMessage(t("activitySaved"));
  };

  const saveActivity = (stageId: string, updated: ConstructionActivity) => {
    onChange(stages.map((stage) =>
      stage.id === stageId
        ? {
            ...stage,
            activities: stage.activities.map((activity) =>
              activity.id === updated.id ? updated : activity,
            ),
          }
        : stage,
    ));
    setMessage(t("activitySaved"));
  };

  const addActivity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const values = new FormData(event.currentTarget);
    const nameHi = String(values.get("nameHi") ?? "").trim();
    const nameEn = String(values.get("nameEn") ?? "").trim();
    if (!nameHi || !nameEn) return;
    const activity = createEmptyActivity(nameHi, nameEn);
    onChange(stages.map((stage) =>
      stage.id === selected.id
        ? { ...stage, activities: [...stage.activities, activity] }
        : stage,
    ));
    event.currentTarget.reset();
    setMessage(t("activitySaved"));
  };

  if (selected) {
    const stageProgress = getStageProgress(selected);
    const status = getStageStatus(selected);
    const questions =
      language === "hi" ? selected.familyQuestionsHi : selected.familyQuestionsEn;
    return (
      <section className="journey-view">
        <button className="journey-back" onClick={() => setSelectedId(null)}>
          <ArrowLeft size={18} /> {t("back")}
        </button>
        <div className="journey-detail-hero">
          <span className="eyebrow">{t("stageDetails")} · {selected.sequence}</span>
          <h1>{stageName(selected, language)}</h1>
          <p>
            {language === "hi" ? selected.descriptionHi : selected.descriptionEn}
          </p>
          <div className="journey-stage-progress">
            <strong>
              {stageProgress.percent === null ? "—" : `${stageProgress.percent}%`}
            </strong>
            <span>{t(statusKeys[status])}</span>
          </div>
        </div>

        {(selected.whyHi || selected.whyEn) && (
          <div className="journey-note-card">
            <CircleHelp size={20} />
            <div>
              <strong>{t("whyThisMatters")}</strong>
              <p>{language === "hi" ? selected.whyHi : selected.whyEn}</p>
            </div>
          </div>
        )}
        {selected.engineerCheckRequired && (
          <div className="journey-engineer-note">
            <HardHat size={19} /> {t("engineerCheck")}
          </div>
        )}
        {questions.length > 0 && (
          <section className="journey-questions panel">
            <h2>{t("familyQuestions")}</h2>
            <ul>{questions.map((question) => <li key={question}>{question}</li>)}</ul>
          </section>
        )}

        <form className="journey-stage-form panel" onSubmit={saveStage}>
          <h2>{t("stageDetails")}</h2>
          <div className="journey-field-grid">
            <label className="field">
              <span>{t("weight")}</span>
              <input
                name="weight"
                type="number"
                min="0.01"
                step="any"
                defaultValue={selected.weight ?? ""}
                inputMode="decimal"
              />
            </label>
            <label className="field journey-check-field">
              <span>{t("applicable")}</span>
              <input
                name="isApplicable"
                type="checkbox"
                defaultChecked={selected.isApplicable}
              />
            </label>
          </div>
          <label className="field">
            <span>{t("notApplicableReason")}{!selected.isApplicable ? " *" : ""}</span>
            <textarea
              name="notApplicableReason"
              rows={2}
              defaultValue={selected.notApplicableReason}
              required={!selected.isApplicable}
            />
          </label>
          <div className="journey-field-grid">
            {([
              ["plannedStartDate", "plannedStart", selected.plannedStartDate],
              ["actualStartDate", "actualStart", selected.actualStartDate],
              ["plannedEndDate", "plannedEnd", selected.plannedEndDate],
              ["actualEndDate", "actualEnd", selected.actualEndDate],
            ] as const).map(([name, label, value]) => (
              <label className="field" key={name}>
                <span>{t(label)}</span>
                <input name={name} type="date" defaultValue={value ?? ""} />
              </label>
            ))}
          </div>
          <button className="btn btn-primary primary-button" type="submit">{t("save")}</button>
        </form>

        <div className="journey-activity-heading">
          <div>
            <h2>{t("activities")}</h2>
            <p>{selected.activities.length} {t("activity")}</p>
          </div>
          <Ruler size={21} />
        </div>
        {selected.activities.map((activity) => (
          <ActivityEditor
            key={activity.id}
            activity={activity}
            language={language}
            t={t}
            onSave={(updated) => saveActivity(selected.id, updated)}
          />
        ))}
        <form className="add-activity-form panel" onSubmit={addActivity}>
          <h3>{t("addActivity")}</h3>
          <div className="journey-field-grid">
            <label className="field">
              <span>{t("activityNameHi")}</span>
              <input name="nameHi" required />
            </label>
            <label className="field">
              <span>{t("activityNameEn")}</span>
              <input name="nameEn" required />
            </label>
          </div>
          <button className="outline-button" type="submit">
            <Plus size={17} /> {t("addActivity")}
          </button>
        </form>
        {message && <p className="journey-status-message" role="status">{message}</p>}
      </section>
    );
  }

  const missingMessage =
    overall.reason === "weights-missing"
      ? t("progressMissingWeights")
      : overall.reason === "no-applicable-stages"
        ? t("progressNoApplicableStages")
        : t("progressMissingActivity");

  return (
    <section className="journey-view">
      <div className="journey-summary">
        <div className="journey-summary-copy">
          <span className="eyebrow">{t("ourHouse")}</span>
          <h1>{t("journey")}</h1>
          <p>{t("journeyHint")}</p>
        </div>
        <div className="journey-progress-orb">
          <strong>{overall.percent === null ? "—" : <AnimatedNumber value={overall.percent} format={(number) => `${Math.round(number)}%`} />}</strong>
          <span>{t("physicalProgress")}</span>
        </div>
        <div className="journey-summary-bottom">
          <span><CheckCircle2 size={17} /> {counts.completed} {t("completed")}</span>
          <span>{counts.ongoing} {t("inProgress")}</span>
          <span>{counts.pending} {t("notStarted")}</span>
        </div>
      </div>
      {overall.percent === null ? (
        <div className="journey-note-card">
          <CircleHelp size={20} />
          <div><strong>{t("progressNotReady")}</strong><p>{missingMessage}</p></div>
        </div>
      ) : (
        <div className="journey-note-card">
          <CheckCircle2 size={20} />
          <div>
            <strong>{verified ? t("progressVerified") : t("progressReported")}</strong>
            {!verified && <p>{t("progressReported")}</p>}
          </div>
        </div>
      )}
      <div className="journey-list-heading">
        <div>
          <h2>{t("stageCount")}: {stages.length}</h2>
          <p>{t("stageDetails")}</p>
        </div>
        <button
          className="outline-button"
          onClick={() => setAddingStage((current) => !current)}
        >
          <Plus size={17} /> {t("addStage")}
        </button>
      </div>
      {addingStage && (
        <form className="add-activity-form panel" onSubmit={addStage}>
          <div className="journey-field-grid">
            <label className="field">
              <span>{t("stageNameHi")}</span>
              <input name="nameHi" required />
            </label>
            <label className="field">
              <span>{t("stageNameEn")}</span>
              <input name="nameEn" required />
            </label>
          </div>
          <div className="cloud-auth-actions">
            <button className="btn btn-primary primary-button" type="submit">{t("addStage")}</button>
            <button type="button" className="text-button" onClick={() => setAddingStage(false)}>
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
      <div className="journey-stage-list">
        {stages.map((stage, index) => {
          const progress = getStageProgress(stage);
          const stageStatus = getStageStatus(stage);
          return (
            <article className="journey-stage-card scroll-reveal" key={stage.id}>
              <button
                className="journey-stage-open"
                onClick={() => setSelectedId(stage.id)}
              >
                <span className="journey-stage-number">{index + 1}</span>
                <span className="journey-stage-copy">
                  <strong>{stageName(stage, language)}</strong>
                  <small>
                    {stage.activities.length} · {t(statusKeys[stageStatus])}
                  </small>
                </span>
                <span className="journey-stage-percent">
                  {progress.percent === null ? "—" : `${progress.percent}%`}
                </span>
              </button>
              <div className="journey-reorder">
                <button
                  type="button"
                  aria-label={t("moveEarlier")}
                  disabled={index === 0}
                  onClick={() => reorder(stage.id, -1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  aria-label={t("moveLater")}
                  disabled={index === stages.length - 1}
                  onClick={() => reorder(stage.id, 1)}
                >
                  <ArrowDown size={16} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ActivityEditor({
  activity,
  language,
  t,
  onSave,
}: {
  activity: ConstructionActivity;
  language: Language;
  t: Translate;
  onSave: (activity: ConstructionActivity) => void;
}) {
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const progress = getActivityProgress(activity);
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const status = statusValues.find((item) => item === values.get("status"));
    const verificationStatus = (
      ["unverified", "pending", "verified"] as const
    ).find((item) => item === values.get("verificationStatus"));
    const plannedQuantity = optionalNumber(values.get("plannedQuantity"));
    const completedQuantity = optionalNumber(values.get("completedQuantity"));
    const weight = optionalNumber(values.get("weight"));
    const notApplicableReason = String(values.get("notApplicableReason") ?? "").trim();
    const quantityRevisionReason = String(values.get("quantityRevisionReason") ?? "").trim();
    const verifiedBy = String(values.get("verifiedBy") ?? "").trim();
    if (!status || !verificationStatus) return;
    if (
      [plannedQuantity, completedQuantity, weight].some(
        (value) => value !== null && !Number.isFinite(value),
      ) ||
      (plannedQuantity !== null && plannedQuantity < 0) ||
      (completedQuantity !== null && completedQuantity < 0) ||
      (weight !== null && weight <= 0)
    ) {
      setError(t("activityReasonRequired"));
      return;
    }
    if (status === "not_applicable" && !notApplicableReason) {
      setError(t("activityReasonRequired"));
      return;
    }
    if (
      plannedQuantity !== null &&
      completedQuantity !== null &&
      completedQuantity > plannedQuantity &&
      !quantityRevisionReason
    ) {
      setError(t("quantityRevisionReason"));
      return;
    }
    if (verificationStatus === "verified" && !verifiedBy) {
      setError(t("activityReasonRequired"));
      return;
    }

    const notes = String(values.get("notes") ?? "").trim();
    const update: ProgressUpdate = {
      id: crypto.randomUUID(),
      updateDate: todayValue(),
      quantityCompleted: completedQuantity,
      status,
      description: notes,
      reportedBy: String(values.get("responsiblePerson") ?? "").trim(),
      verificationStatus,
      verifiedBy: verificationStatus === "verified" ? verifiedBy : null,
      verifiedAt: verificationStatus === "verified" ? new Date().toISOString() : null,
    };
    onSave({
      ...activity,
      status,
      notApplicableReason,
      importance: values.get("importance") === "critical" ? "critical" : "normal",
      unit: String(values.get("unit") ?? "").trim() || null,
      plannedQuantity,
      completedQuantity,
      weight,
      plannedStartDate: String(values.get("plannedStartDate") || "") || null,
      actualStartDate: String(values.get("actualStartDate") || "") || null,
      plannedEndDate: String(values.get("plannedEndDate") || "") || null,
      actualEndDate: String(values.get("actualEndDate") || "") || null,
      responsiblePerson: String(values.get("responsiblePerson") ?? "").trim(),
      verificationStatus,
      verifiedBy: verificationStatus === "verified" ? verifiedBy : null,
      verifiedAt: verificationStatus === "verified" ? new Date().toISOString() : null,
      quantityRevisionReason: quantityRevisionReason || null,
      notes,
      updates: [...activity.updates, update],
    });
    setError("");
    setExpanded(false);
  };

  return (
    <details
      className="journey-activity-card"
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        <span className={`activity-status-dot ${activity.status}`} />
        <span className="journey-activity-copy">
          <strong>{activityName(activity, language)}</strong>
          <small>{t(statusKeys[activity.status])} · {t(verificationKeys[activity.verificationStatus])}</small>
        </span>
        <span className="journey-stage-percent">
          {progress ? `${progress.percent}%` : "—"}
        </span>
      </summary>
      <form className="journey-activity-form" onSubmit={save}>
        <p className="activity-explanation">
          {language === "hi" ? activity.explanationHi : activity.explanationEn}
        </p>
        {(activity.whyHi || activity.whyEn) && (
          <p className="activity-explanation">
            {language === "hi" ? activity.whyHi : activity.whyEn}
          </p>
        )}
        <div className="journey-field-grid">
          <label className="field">
            <span>{t("status")}</span>
            <select name="status" defaultValue={activity.status}>
              {statusValues.map((status) => (
                <option key={status} value={status}>{t(statusKeys[status])}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("importance")}</span>
            <select name="importance" defaultValue={activity.importance}>
              <option value="normal">{t("normalImportance")}</option>
              <option value="critical">{t("criticalImportance")}</option>
            </select>
          </label>
        </div>
        <div className="journey-field-grid">
          <label className="field">
            <span>{t("weight")}</span>
            <input name="weight" type="number" min="0.01" step="any" defaultValue={activity.weight ?? ""} />
          </label>
          <label className="field">
            <span>{t("unitLabel")}</span>
            <input name="unit" defaultValue={activity.unit ?? ""} />
          </label>
        </div>
        <div className="journey-field-grid">
          <label className="field">
            <span>{t("plannedQuantity")}</span>
            <input name="plannedQuantity" type="number" min="0" step="any" defaultValue={activity.plannedQuantity ?? ""} />
          </label>
          <label className="field">
            <span>{t("completedQuantity")}</span>
            <input name="completedQuantity" type="number" min="0" step="any" defaultValue={activity.completedQuantity ?? ""} />
          </label>
        </div>
        <div className="journey-field-grid">
          {([
            ["plannedStartDate", "plannedStart", activity.plannedStartDate],
            ["actualStartDate", "actualStart", activity.actualStartDate],
            ["plannedEndDate", "plannedEnd", activity.plannedEndDate],
            ["actualEndDate", "actualEnd", activity.actualEndDate],
          ] as const).map(([name, label, value]) => (
            <label className="field" key={name}>
              <span>{t(label)}</span>
              <input name={name} type="date" defaultValue={value ?? ""} />
            </label>
          ))}
        </div>
        <label className="field">
          <span>{t("responsiblePerson")}</span>
          <input name="responsiblePerson" defaultValue={activity.responsiblePerson} />
        </label>
        <div className="journey-field-grid">
          <label className="field">
            <span>{t("verification")}</span>
            <select name="verificationStatus" defaultValue={activity.verificationStatus}>
              {(["unverified", "pending", "verified"] as const).map((value) => (
                <option key={value} value={value}>{t(verificationKeys[value])}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("verifiedBy")}</span>
            <input name="verifiedBy" defaultValue={activity.verifiedBy ?? ""} />
          </label>
        </div>
        <label className="field">
          <span>{t("notApplicableReason")}{activity.status === "not_applicable" ? " *" : ""}</span>
          <textarea
            name="notApplicableReason"
            rows={2}
            defaultValue={activity.notApplicableReason}
            required={activity.status === "not_applicable"}
          />
        </label>
        <label className="field">
          <span>{t("quantityRevisionReason")}</span>
          <textarea
            name="quantityRevisionReason"
            rows={2}
            defaultValue={activity.quantityRevisionReason ?? ""}
          />
        </label>
        <label className="field">
          <span>{t("notes")}</span>
          <textarea name="notes" rows={3} defaultValue={activity.notes} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary primary-button" type="submit">{t("saveActivity")}</button>
      </form>
    </details>
  );
}

export function WeeklyConstructionReport({
  t,
  language,
  stages,
  updates,
  expenses,
  payments,
}: {
  t: Translate;
  language: Language;
  stages: ConstructionStage[];
  updates: { title: string; date: string }[];
  expenses: ExpenseRecord[];
  payments: PaymentRecord[];
}) {
  const { start, entries, weeklyExpenses, weeklyPayments } = useMemo(() => {
    const end = todayValue();
    const startDate = new Date(`${end}T00:00:00`);
    startDate.setDate(startDate.getDate() - 6);
    const startValue = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, "0")}-${String(startDate.getDate()).padStart(2, "0")}`;
    const workEntries = [
      ...updates
        .filter((update) => update.date >= startValue && update.date <= end)
        .map((update) => ({ date: update.date, title: update.title })),
      ...stages.flatMap((stage) =>
        stage.activities.flatMap((activity) =>
          activity.updates
            .filter((update) => update.updateDate >= startValue && update.updateDate <= end)
            .map((update) => ({
              date: update.updateDate,
              title: `${language === "hi" ? activity.nameHi : activity.nameEn}: ${update.description || t(statusKeys[update.status])}`,
            })),
        ),
      ),
    ].sort((a, b) => b.date.localeCompare(a.date));
    const sumForWeek = <T extends { amount: number; date: string }>(records: T[]) =>
      records.reduce(
        (sum, record) => record.date >= startValue && record.date <= end ? sum + record.amount : sum,
        0,
      );
    return {
      start: startValue,
      entries: workEntries,
      weeklyExpenses: sumForWeek(expenses),
      weeklyPayments: sumForWeek(payments),
    };
  }, [expenses, language, payments, stages, t, updates]);

  const overall = getOverallPhysicalProgress(stages);
  const money = (amount: number) =>
    new Intl.NumberFormat(language === "hi" ? "hi-IN" : "en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <section className="weekly-report-view">
      <header className="weekly-report-toolbar">
        <div>
          <span className="eyebrow">{t("lastSevenDays")}</span>
          <h1>{t("report")}</h1>
          <p>{t("reportHint")} · {start} — {todayValue()}</p>
        </div>
        <button className="btn btn-primary primary-button no-print" onClick={() => window.print()}>
          <Printer size={18} /> {t("printReport")}
        </button>
      </header>
      <div className="weekly-report-summary">
        <div className="mini-metric">
          <span>{t("physicalProgress")}</span>
          <strong>{overall.percent === null ? t("progressNotReady") : `${overall.percent}%`}</strong>
        </div>
        <div className="mini-metric">
          <span>{t("weeklyExpenses")}</span>
          <strong>{money(weeklyExpenses)}</strong>
        </div>
        <div className="mini-metric">
          <span>{t("weeklyPayments")}</span>
          <strong>{money(weeklyPayments)}</strong>
        </div>
      </div>
      <p className="weekly-report-footnote">
        {overall.percent === null
          ? t("progressNotReady")
          : overall.verified
            ? t("progressVerified")
            : t("progressReported")}
      </p>
      <div className="helper-note no-print">
        <CircleHelp size={18} /><span>{t("notAnOutstandingBalance")}</span>
      </div>
      <div className="weekly-work-list">
        <h2>{t("weeklyWork")}</h2>
        {entries.length ? entries.map((entry, index) => (
          <article className="weekly-work-row" key={`${entry.date}-${index}`}>
            <span className="timeline-marker" />
            <div><small>{entry.date}</small><strong>{entry.title}</strong></div>
          </article>
        )) : (
          <p className="muted-paragraph">
            {weeklyExpenses === 0 && weeklyPayments === 0
              ? t("noWeeklyRecords")
              : t("noWork")}
          </p>
        )}
      </div>
      <div className="weekly-report-footnote">{t("notAnOutstandingBalance")}</div>
    </section>
  );
}

export function ConstructionGuide({
  t,
  language,
}: {
  t: Translate;
  language: Language;
}) {
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [projectId, setProjectId] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<ConstructionGuideResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "signedOut" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const supabase = getSupabaseBrowserClient();

  useEffect(() => {
    let active = true;
    if (!supabase) {
      return () => { active = false; };
    }
    void (async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (!active) return;
      if (userError && userError.name !== "AuthSessionMissingError") {
        console.error("Could not check the construction guide session.", userError);
        setState("error");
        return;
      }
      if (!userData.user) {
        setState("signedOut");
        return;
      }
      const { data, error: projectError } = await supabase
        .from("construction_projects")
        .select("id, name")
        .order("created_at", { ascending: false });
      if (!active) return;
      if (projectError) {
        console.error("Could not load projects for the construction guide.", projectError);
        setState("error");
        return;
      }
      const projectList = data ?? [];
      setProjects(projectList);
      setProjectId(projectList[0]?.id ?? "");
      setState("ready");
    })();
    return () => { active = false; };
  }, [supabase]);

  const ask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!projectId || !question.trim()) return;
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const response = await fetch("/api/construction-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, question: question.trim(), language }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        setError(
          response.status === 401
            ? t("authRequired")
            : response.status === 503
              ? t("cloudSetupNeeded")
              : t("cloudError"),
        );
        return;
      }
      const parsed = constructionGuideResponseSchema.safeParse(payload);
      if (!parsed.success) {
        console.error("Construction guide returned an invalid response.", parsed.error);
        setError(t("cloudError"));
        return;
      }
      setAnswer(parsed.data);
    } catch (requestError) {
      console.error("Could not reach the construction guide.", requestError);
      setError(t("cloudError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="guide-view">
      <div className="journey-summary guide-summary">
        <div className="journey-summary-copy">
          <span className="eyebrow">
            <Sparkles size={15} /> SVAR
            <span className="guide-ai-badge">{t("aiPowered")}</span>
          </span>
          <h1>{t("guide")}</h1>
          <p>{t("guideHint")}</p>
        </div>
      </div>
      <div className="journey-note-card">
        <CircleHelp size={20} />
        <div><strong>{t("cloudProject")}</strong><p>{t("cloudDataOnly")}</p></div>
      </div>
      {!supabase && <p className="field-hint">{t("cloudSetupNeeded")}</p>}
      {supabase && state === "signedOut" && <p className="field-hint">{t("authRequired")}</p>}
      {supabase && state === "loading" && <p className="field-hint">{t("saving")}</p>}
      {supabase && state === "error" && <p className="form-error" role="alert">{t("cloudError")}</p>}
      {supabase && state === "ready" && projects.length === 0 && (
        <p className="field-hint">{t("noCloudProjects")}</p>
      )}
      {supabase && state === "ready" && projects.length > 0 && (
        <>
          <form className="guide-form panel" onSubmit={(event) => void ask(event)}>
            <label className="field">
              <span>{t("cloudProject")}</span>
              <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                <option value="">{t("chooseCloudProject")}</option>
                {projects.map((project) => (
                  <option value={project.id} key={project.id}>{project.name.replace(/SVARP/g, "SVAR")}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("guideQuestion")}</span>
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                rows={4}
                maxLength={1000}
                required
              />
            </label>
            <button className="btn btn-primary primary-button" disabled={busy || !projectId}>
              <Sparkles size={18} /> {busy ? t("saving") : t("askGuide")}
            </button>
          </form>
          {error && <p className="form-error" role="alert">{error}</p>}
          {answer && (
            <article className="guide-answer panel">
              <p className="guide-ai-generated">
                <Sparkles size={16} />
                <span>{t("aiGeneratedNotice")}</span>
              </p>
              <h2>{t("guideAnswer")}</h2>
              <p>{answer.answer}</p>
              {answer.nextSteps.length > 0 && (
                <>
                  <h3>{t("guideNextSteps")}</h3>
                  <ul>{answer.nextSteps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}</ul>
                </>
              )}
              {answer.cautions.length > 0 && (
                <>
                  <h3>{t("guideCautions")}</h3>
                  <ul>{answer.cautions.map((caution, index) => <li key={`${index}-${caution}`}>{caution}</li>)}</ul>
                </>
              )}
            </article>
          )}
        </>
      )}
      <p className="guide-disclaimer"><ClipboardList size={17} /> {t("guideDisclaimer")}</p>
    </section>
  );
}
