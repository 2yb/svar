"use client";

import { useEffect, useMemo, useState } from "react";
import { CloudDownload, CloudUpload, RefreshCw } from "lucide-react";
import type { ProjectState } from "@/lib/project-state";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  ProjectBackupError,
  restoreProjectBackup,
  uploadProjectBackup,
} from "@/lib/supabase/project-backup";
import type { TranslationKey } from "@/lib/translations";

type Translate = (key: TranslationKey) => string;
type CloudProject = { id: string; name: string };

function isCodedError(error: unknown): error is { code: string } {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string";
}

function errorKey(error: unknown): TranslationKey {
  if (error instanceof ProjectBackupError) {
    if (error.reason === "missing-local-document") return "cloudBackupMissingFile";
    if (error.reason === "missing-backup") return "cloudBackupMissing";
    return "cloudBackupInvalid";
  }
  if (isCodedError(error)) {
    if (error.code === "40001") return "cloudBackupConflict";
    if (error.code === "42501") return "cloudPermissionError";
    if (["42P01", "PGRST202", "PGRST205"].includes(error.code)) {
      return "cloudDatabaseSetupNeeded";
    }
  }
  return "cloudError";
}

export function CloudBackup({
  t,
  state,
  onCloudLink,
  onRestore,
}: {
  t: Translate;
  state: ProjectState;
  onCloudLink: (projectId: string, revision: number) => void;
  onRestore: (state: ProjectState) => void;
}) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [projectResult, setProjectResult] = useState<{
    userId: string | null;
    projects: CloudProject[];
  }>({ userId: null, projects: [] });
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [revisionResult, setRevisionResult] = useState<{
    projectId: string;
    revision: number | null;
  }>({ projectId: "", revision: null });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [messageKey, setMessageKey] = useState<TranslationKey | null>(null);
  const [errorTranslationKey, setErrorTranslationKey] =
    useState<TranslationKey | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setAuthLoading(false);
      setErrorTranslationKey(null);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Could not check the cloud backup session.", error.name);
        setErrorTranslationKey("cloudError");
      }
      setUserId(data.session?.user.id ?? null);
      setAuthLoading(false);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error(
        "Could not check the cloud backup session.",
        error instanceof Error ? error.name : "Unknown error",
      );
      setErrorTranslationKey("cloudError");
      setAuthLoading(false);
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("construction_projects")
          .select("id,name")
          .order("created_at", { ascending: false });
        if (!active) return;
        if (error) {
          console.error("Could not load cloud projects.", error.code);
          setErrorTranslationKey(errorKey(error));
          setProjectResult({ userId, projects: [] });
          return;
        }
        const availableProjects = data ?? [];
        setProjectResult({ userId, projects: availableProjects });
        const linkedProject = availableProjects.find(
          (project) => project.id === state.cloudProjectId,
        );
        setSelectedProjectId(linkedProject?.id ?? "");
      } catch (error) {
        if (!active) return;
        console.error(
          "Could not load cloud projects.",
          error instanceof Error ? error.name : "Unknown error",
        );
        setErrorTranslationKey("cloudError");
        setProjectResult({ userId, projects: [] });
      }
    })();
    return () => {
      active = false;
    };
  }, [state.cloudProjectId, supabase, userId]);

  useEffect(() => {
    if (!supabase || !selectedProjectId) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("project_state_backups")
          .select("revision")
          .eq("project_id", selectedProjectId)
          .maybeSingle();
        if (!active) return;
        if (error) {
          console.error("Could not read the cloud backup revision.", error.code);
          setErrorTranslationKey(errorKey(error));
          setRevisionResult({ projectId: selectedProjectId, revision: null });
        } else {
          setRevisionResult({
            projectId: selectedProjectId,
            revision: data?.revision ?? 0,
          });
        }
      } catch (error) {
        if (!active) return;
        console.error(
          "Could not read the cloud backup revision.",
          error instanceof Error ? error.name : "Unknown error",
        );
        setErrorTranslationKey("cloudError");
        setRevisionResult({ projectId: selectedProjectId, revision: null });
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedProjectId, supabase]);

  const projects =
    projectResult.userId === userId ? projectResult.projects : [];
  const projectsLoading = Boolean(userId) && projectResult.userId !== userId;
  const remoteRevision =
    revisionResult.projectId === selectedProjectId
      ? revisionResult.revision
      : null;
  const revisionLoading =
    selectedProjectId !== "" && revisionResult.projectId !== selectedProjectId;

  const fail = (error: unknown) => {
    console.error(
      "Cloud backup operation failed.",
      error instanceof Error ? error.name : "Unknown error",
    );
    setErrorTranslationKey(errorKey(error));
    setMessageKey(null);
  };

  const saveBackup = async (projectId: string, expectedRevision: number) => {
    if (!supabase) return;
    setBusy(true);
    setMessageKey(null);
    setErrorTranslationKey(null);
    setProgress(t("cloudBackupPreparing"));
    try {
      const { revision, cleanupWarning } = await uploadProjectBackup(
        supabase,
        projectId,
        expectedRevision,
        state,
        (completed, total) => {
          setProgress(total > 0
            ? `${t("cloudBackupFilesProgress")} ${completed}/${total}`
            : t("cloudBackupSaving"));
        },
      );
      onCloudLink(projectId, revision);
      setSelectedProjectId(projectId);
      setRevisionResult({ projectId, revision });
      setMessageKey(cleanupWarning ? "cloudBackupDoneWithCleanup" : "cloudBackupDone");
      setProgress("");
    } catch (error) {
      fail(error);
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  const backupCurrentRecords = async () => {
    if (!supabase || !selectedProjectId || remoteRevision === null) return;
    const isLinkedProject = state.cloudProjectId === selectedProjectId;
    const expectedRevision = isLinkedProject ? state.cloudRevision : 0;
    if (remoteRevision !== expectedRevision) {
      setErrorTranslationKey(
        remoteRevision > 0 && !isLinkedProject
          ? "cloudRestoreBeforeBackup"
          : "cloudBackupConflict",
      );
      return;
    }
    if (
      !isLinkedProject &&
      !window.confirm(t("cloudBackupConfirm"))
    ) return;
    await saveBackup(selectedProjectId, expectedRevision);
  };

  const createProjectAndBackup = async () => {
    if (!supabase || !userId) return;
    setBusy(true);
    setMessageKey(null);
    setErrorTranslationKey(null);
    try {
      const { data: project, error } = await supabase
        .from("construction_projects")
        .insert({
          name: state.projectName,
          location: state.city,
          construction_type:
            state.constructionType === "gPlusOne" ? "G+1 residential" : "Other",
          created_by: userId,
        })
        .select("id,name")
        .single();
      if (error) throw error;
      setProjectResult((current) => ({
        userId,
        projects: [
          project,
          ...current.projects.filter((item) => item.id !== project.id),
        ],
      }));
      await saveBackup(project.id, 0);
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  };

  const restoreBackup = async () => {
    if (!supabase || !selectedProjectId || !remoteRevision) return;
    if (!window.confirm(t("cloudRestoreConfirm"))) return;
    setBusy(true);
    setMessageKey(null);
    setErrorTranslationKey(null);
    setProgress(t("cloudBackupRestoring"));
    try {
      const restored = await restoreProjectBackup(
        supabase,
        selectedProjectId,
        state.language,
      );
      onRestore(restored.state);
      setRevisionResult({
        projectId: selectedProjectId,
        revision: restored.revision,
      });
      setMessageKey("cloudRestoreDone");
      setProgress("");
    } catch (error) {
      fail(error);
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel cloud-backup-panel">
      <div className="settings-heading">
        <RefreshCw size={20} />
        <div>
          <h2>{t("cloudBackupTitle")}</h2>
          <p>{t("cloudBackupHint")}</p>
        </div>
      </div>
      {!supabase ? (
        <p className="field-hint">{t("authNotConfigured")}</p>
      ) : authLoading ? (
        <p className="field-hint">{t("saving")}</p>
      ) : !userId ? (
        <p className="field-hint">{t("authRequired")}</p>
      ) : (
        <>
          {projectsLoading ? (
            <p className="field-hint">{t("saving")}</p>
          ) : (
            <>
              {projects.length > 0 && (
                <label className="field">
                  <span>{t("cloudProject")}</span>
                  <select
                    value={selectedProjectId}
                    onChange={(event) => {
                      setSelectedProjectId(event.target.value);
                      setMessageKey(null);
                      setErrorTranslationKey(null);
                    }}
                  >
                    <option value="">{t("chooseCloudProject")}</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>{project.name.replace(/SVARP/g, "SVAR")}</option>
                    ))}
                  </select>
                </label>
              )}
              {selectedProjectId && remoteRevision !== null && (
                <p className="cloud-backup-revision">
                  {remoteRevision > 0
                    ? `${t("cloudBackupRevision")} ${remoteRevision}`
                    : t("cloudBackupEmpty")}
                </p>
              )}
              <div className="cloud-backup-actions">
                <button
                  type="button"
                  className="btn btn-primary primary-button"
                  disabled={busy || projectsLoading}
                  onClick={() => void createProjectAndBackup()}
                >
                  <CloudUpload size={18} /> {t("cloudCreateAndBackup")}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={
                    busy ||
                    !selectedProjectId ||
                    remoteRevision === null ||
                    revisionLoading
                  }
                  onClick={() => void backupCurrentRecords()}
                >
                  <CloudUpload size={18} /> {t("cloudBackupNow")}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy || !selectedProjectId || !remoteRevision}
                  onClick={() => void restoreBackup()}
                >
                  <CloudDownload size={18} /> {t("cloudRestoreNow")}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {progress && <p className="field-hint" role="status">{progress}</p>}
      {messageKey && <p className="auth-message" role="status">{t(messageKey)}</p>}
      {errorTranslationKey && (
        <p className="form-error" role="alert">{t(errorTranslationKey)}</p>
      )}
    </section>
  );
}
