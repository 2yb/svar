"use client";

import { FormEvent, useEffect, useState } from "react";
import { Bot, Pause, Play, Send, Sparkles, Square } from "lucide-react";
import { ZodError } from "zod";
import {
  createProjectAssistantContext,
  getProjectAssistantSources,
  prepareHindiSpeech,
  projectAssistantChatSchema,
  projectAssistantSummarySchema,
  type ProjectAssistantSummary,
} from "@/lib/project-assistant";
import { ProjectState } from "@/lib/project-state";
import { TranslationKey, translations } from "@/lib/translations";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  sourceIds?: string[];
};
type SpeechState = "idle" | "speaking" | "paused";

class AssistantRequestError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function getErrorCode(value: unknown): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    typeof value.code === "string"
  ) {
    return value.code;
  }
  return "REQUEST_FAILED";
}

function Evidence({
  sourceIds,
  labels,
  label,
}: {
  sourceIds: string[];
  labels: Record<string, string>;
  label: string;
}) {
  const entries = Array.from(new Set(sourceIds))
    .map((id) => labels[id])
    .filter((sourceLabel): sourceLabel is string => Boolean(sourceLabel));

  if (entries.length === 0) return null;

  return (
    <p className="project-assistant-evidence">
      <strong>{label}:</strong> {entries.join(" · ")}
    </p>
  );
}

function PointList({
  title,
  items,
  labels,
  evidenceLabel,
}: {
  title: string;
  items: Array<{ text: string; sourceIds: string[] }>;
  labels: Record<string, string>;
  evidenceLabel: string;
}) {
  if (items.length === 0) return null;

  return (
    <section className="project-assistant-list">
      <h4>{title}</h4>
      <ul>
        {items.map((item, index) => (
          <li key={`${title}-${index}`}>
            <p>{item.text}</p>
            <Evidence
              sourceIds={item.sourceIds}
              labels={labels}
              label={evidenceLabel}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ProjectAssistant({ data }: { data: ProjectState }) {
  const language = data.language;
  const t = (key: TranslationKey) => translations[language][key];
  const [summary, setSummary] = useState<ProjectAssistantSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [sourceLabels, setSourceLabels] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<"summary" | "chat" | null>(null);
  const [speechState, setSpeechState] = useState<SpeechState>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const localizedError = (reason: unknown) => {
    if (reason instanceof ZodError) return t("assistantDataInvalid");
    if (!(reason instanceof AssistantRequestError)) return t("assistantError");

    const errorKeys: Record<string, TranslationKey> = {
      GROQ_NOT_CONFIGURED: "assistantSetupNeeded",
      GROQ_AUTH_FAILED: "assistantGroqAuthError",
      GROQ_RATE_LIMITED: "assistantGroqRateLimitError",
      GROQ_BAD_REQUEST: "assistantGroqRequestError",
      GROQ_CONTEXT_TOO_LARGE: "assistantContextTooLarge",
      GROQ_UNAVAILABLE: "assistantGroqUnavailable",
      CONTEXT_TOO_LARGE: "assistantContextTooLarge",
      INVALID_REQUEST: "assistantDataInvalid",
      INVALID_RESPONSE: "assistantInvalidOutput",
      INVALID_SPOKEN_GREETING: "assistantInvalidOutput",
    };
    const errorKey = errorKeys[reason.code];
    if (errorKey) return t(errorKey);
    return t("assistantError");
  };

  const handleLatestUpdate = async () => {
    setBusyAction("summary");
    setError("");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeechState("idle");

    try {
      const context = createProjectAssistantContext(data);
      const labels = Object.fromEntries(
        getProjectAssistantSources(context).map((source) => [
          source.id,
          source.date ? `${source.label} (${source.date})` : source.label,
        ]),
      );
      setSourceLabels(labels);

      const response = await fetch("/api/project-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "summary", context }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new AssistantRequestError(getErrorCode(payload));

      const parsed = projectAssistantSummarySchema.safeParse(payload);
      if (!parsed.success) throw new AssistantRequestError("INVALID_RESPONSE");
      if (!parsed.data.spokenSummary.startsWith("नमस्ते SVAR परिवार")) {
        throw new AssistantRequestError("INVALID_SPOKEN_GREETING");
      }
      setSummary(parsed.data);
    } catch (reason) {
      setError(localizedError(reason));
    } finally {
      setBusyAction(null);
    }
  };

  const startHindiSpeech = () => {
    setError("");
    if (!summary) {
      setError(t("assistantGenerateFirst"));
      return;
    }
    if (
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      setError(t("assistantNoHindiVoice"));
      return;
    }

    const hindiVoice = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith("hi"));
    if (!hindiVoice) {
      setError(t("assistantNoHindiVoice"));
      return;
    }

    const utterance = new SpeechSynthesisUtterance(prepareHindiSpeech(summary.spokenSummary));
    utterance.voice = hindiVoice;
    utterance.lang = hindiVoice.lang || "hi-IN";
    utterance.rate = 0.92;
    utterance.onend = () => setSpeechState("idle");
    utterance.onerror = () => {
      setSpeechState("idle");
      setError(translations[language].assistantSpeechError);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setSpeechState("speaking");
  };

  const toggleHindiSpeech = () => {
    setError("");
    if (!summary) {
      setError(t("assistantGenerateFirst"));
      return;
    }
    if (speechState === "speaking") {
      window.speechSynthesis.pause();
      setSpeechState("paused");
      return;
    }
    if (speechState === "paused") {
      window.speechSynthesis.resume();
      setSpeechState("speaking");
      return;
    }
    startHindiSpeech();
  };

  const stopHindiSpeech = () => {
    window.speechSynthesis.cancel();
    setSpeechState("idle");
  };

  const handleChat = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = question.trim();
    if (!message || busyAction) return;

    const nextMessages = [...messages, { role: "user" as const, text: message }];
    setMessages(nextMessages);
    setQuestion("");
    setBusyAction("chat");
    setError("");

    try {
      const context = createProjectAssistantContext(data);
      const labels = Object.fromEntries(
        getProjectAssistantSources(context).map((source) => [
          source.id,
          source.date ? `${source.label} (${source.date})` : source.label,
        ]),
      );
      setSourceLabels(labels);

      const response = await fetch("/api/project-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          context,
          question: message,
          history: messages.slice(-8).map(({ role, text }) => ({ role, text })),
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new AssistantRequestError(getErrorCode(payload));

      const parsed = projectAssistantChatSchema.safeParse(payload);
      if (!parsed.success) throw new AssistantRequestError("INVALID_RESPONSE");
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          text: parsed.data.answer,
          sourceIds: parsed.data.sourceIds,
        },
      ]);
    } catch (reason) {
      setError(localizedError(reason));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="project-assistant panel scroll-reveal" aria-labelledby="project-assistant-title">
      <div className="section-heading project-assistant-heading">
        <div>
          <h2 id="project-assistant-title">{t("assistantTitle")}</h2>
          <p>{t("assistantDescription")}</p>
        </div>
        <span className="project-assistant-ai-label">
          <Sparkles size={14} />
          {t("assistantAiLabel")}
        </span>
      </div>

      <p className="project-assistant-privacy">{t("assistantPrivacyNotice")}</p>

      <div className="project-assistant-actions">
        <button
          type="button"
          className="btn btn-primary project-assistant-play-button"
          onClick={() => void handleLatestUpdate()}
          disabled={busyAction !== null}
        >
          {busyAction === "summary" ? (
            <span className="loading-skeleton" aria-hidden="true" />
          ) : (
            <Sparkles size={18} />
          )}
          {busyAction === "summary" ? t("assistantPreparing") : t("assistantPlayLatest")}
        </button>
        <div className="project-assistant-speech-control">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={toggleHindiSpeech}
            aria-pressed={speechState === "speaking"}
          >
            {speechState === "speaking" ? <Pause size={17} /> : <Play size={17} />}
            {speechState === "speaking"
              ? t("assistantPause")
              : speechState === "paused"
                ? t("assistantResume")
                : t("assistantListen")}
          </button>
          {speechState !== "idle" && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={stopHindiSpeech}
            >
              <Square size={15} />
              {t("assistantStop")}
            </button>
          )}
          <span className="project-assistant-audio-label">
            {t("assistantAudioLabel")}
          </span>
        </div>
      </div>

      {summary && (
        <div className="project-assistant-summary" aria-live="polite">
          <div className="project-assistant-summary-heading">
            <h3>{t("assistantSummary")}</h3>
            <span>{t("assistantAiLabel")}</span>
          </div>
          <p className="project-assistant-summary-text">{summary.summary.text}</p>
          <Evidence
            sourceIds={summary.summary.sourceIds}
            labels={sourceLabels}
            label={t("assistantSources")}
          />
          <div className="project-assistant-lists">
            <PointList
              title={t("assistantProgress")}
              items={summary.progress}
              labels={sourceLabels}
              evidenceLabel={t("assistantSources")}
            />
            <PointList
              title={t("assistantGoingWell")}
              items={summary.goingWell}
              labels={sourceLabels}
              evidenceLabel={t("assistantSources")}
            />
            <PointList
              title={t("assistantAttention")}
              items={summary.attention}
              labels={sourceLabels}
              evidenceLabel={t("assistantSources")}
            />
            {summary.nextActions.length > 0 && (
              <section className="project-assistant-list">
                <h4>{t("assistantNextSteps")}</h4>
                <ul>
                  {summary.nextActions.map((action, index) => (
                    <li key={`next-action-${index}`}>
                      <p>
                        {action.text}
                        {action.owner && (
                          <span className="project-assistant-owner">
                            {" "}{t("assistantOwner")}: {action.owner}
                          </span>
                        )}
                      </p>
                      <Evidence
                        sourceIds={action.sourceIds}
                        labels={sourceLabels}
                        label={t("assistantSources")}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      <div className="project-assistant-chat">
        <h3>
          <Bot size={18} />
          {t("assistantChatTitle")}
        </h3>
        {messages.length > 0 && (
          <div className="project-assistant-messages" aria-live="polite">
            {messages.map((message, index) => (
              <article
                className={`project-assistant-message ${message.role}`}
                key={`${message.role}-${index}`}
              >
                <p>{message.text}</p>
                {message.role === "assistant" && (
                  <>
                    <span className="project-assistant-message-ai">
                      {t("assistantAiLabel")}
                    </span>
                    <Evidence
                      sourceIds={message.sourceIds ?? []}
                      labels={sourceLabels}
                      label={t("assistantSources")}
                    />
                  </>
                )}
              </article>
            ))}
          </div>
        )}
        <form className="project-assistant-chat-form" onSubmit={handleChat}>
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={t("assistantChatPlaceholder")}
            maxLength={1000}
            rows={3}
            aria-label={t("assistantChatPlaceholder")}
          />
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={!question.trim() || busyAction !== null}
          >
            {busyAction === "chat" ? (
              <span className="loading-skeleton" aria-hidden="true" />
            ) : (
              <Send size={17} />
            )}
            {busyAction === "chat" ? t("assistantWorking") : t("assistantSend")}
          </button>
        </form>
      </div>

      {error && <p className="project-assistant-error" role="alert">{error}</p>}
      <p className="project-assistant-disclaimer">{t("assistantDisclaimer")}</p>
    </section>
  );
}
