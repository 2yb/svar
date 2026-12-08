"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ExternalLink,
  FileText,
  MapPin,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import {
  ContactKind,
  FamilyContact,
  FamilyDocument,
  SavedPlace,
  deleteDocumentFile,
  getDocumentFile,
  saveDocumentFile,
} from "@/lib/family-records";
import { openStreetMapProvider, PlaceSearchResult } from "@/lib/places/map-provider";
import { Language, TranslationKey } from "@/lib/translations";

type Translate = (key: TranslationKey) => string;

type ExpenseReportRecord = {
  id: string;
  title: string;
  amount: number;
  category: string;
  person: string;
  date: string;
};

type PaymentReportRecord = {
  id: string;
  person: string;
  amount: number;
  method: string;
  date: string;
};

const contactKindKeys: Record<ContactKind, TranslationKey> = {
  family: "family",
  contractor: "contractor",
  supplier: "supplier",
  engineer: "engineer",
  architect: "architect",
  labor: "labor",
  other: "other",
};

const documentCategoryKeys: Record<FamilyDocument["category"], TranslationKey> = {
  receipt: "docReceipt",
  plan: "docPlan",
  contract: "docContract",
  other: "docOther",
};

const dateToday = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const phoneDigits = (phone: string) => phone.replace(/\D/g, "");

const whatsAppNumber = (phone: string) => {
  const digits = phoneDigits(phone);
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
};

export function ContactsModule({
  t,
  contacts,
  onChange,
}: {
  t: Translate;
  contacts: FamilyContact[];
  onChange: (contacts: FamilyContact[]) => void;
}) {
  const [error, setError] = useState("");

  const addContact = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name") ?? "").trim();
    const phone = String(values.get("phone") ?? "").trim();
    const whatsapp = String(values.get("whatsapp") ?? "").trim();
    if (!name || !phone) {
      setError(t("contactRequired"));
      return;
    }
    if (!/^\+?[\d\s()-]{7,20}$/.test(phone) ||
      (whatsapp && !/^\+?[\d\s()-]{7,20}$/.test(whatsapp))) {
      setError(t("contactPhoneError"));
      return;
    }
    const kind =
      (Object.keys(contactKindKeys) as ContactKind[]).find(
        (value) => value === values.get("kind"),
      ) ?? "other";
    const contact: FamilyContact = {
      id: crypto.randomUUID(),
      name,
      kind,
      phone,
      whatsapp: whatsapp || phone,
      notes: String(values.get("notes") ?? "").trim(),
    };
    onChange([contact, ...contacts]);
    event.currentTarget.reset();
    setError("");
  };

  const removeContact = (contact: FamilyContact) => {
    if (!window.confirm(t("confirmDelete"))) return;
    onChange(contacts.filter((item) => item.id !== contact.id));
  };

  return (
    <section className="family-module">
      <div className="family-module-intro">
        <Users size={20} />
        <p>{t("contactDetail")}</p>
      </div>
      <form className="family-module-form panel" onSubmit={addContact}>
        <h2>{t("addContact")}</h2>
        <div className="family-module-fields">
          <label className="field">
            <span>{t("contactName")}</span>
            <input name="name" autoComplete="name" required />
          </label>
          <label className="field">
            <span>{t("contactRole")}</span>
            <select name="kind" defaultValue="other">
              {(Object.keys(contactKindKeys) as ContactKind[]).map((kind) => (
                <option key={kind} value={kind}>{t(contactKindKeys[kind])}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("phoneNumber")}</span>
            <input name="phone" type="tel" autoComplete="tel" required />
          </label>
          <label className="field">
            <span>{t("whatsappNumber")}</span>
            <input name="whatsapp" type="tel" />
          </label>
        </div>
        <label className="field">
          <span>{t("note")}</span>
          <textarea name="notes" rows={2} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary primary-button" type="submit">
          <Plus size={18} /> {t("addContact")}
        </button>
      </form>

      {contacts.length ? (
        <div className="family-contact-list">
          {contacts.map((contact) => {
            const whatsapp = whatsAppNumber(contact.whatsapp);
            return (
              <article className="family-contact-card panel" key={contact.id}>
                <div className="family-contact-heading">
                  <span className="secondary-icon"><Users size={20} /></span>
                  <div>
                    <strong>{contact.name}</strong>
                    <small>{t(contactKindKeys[contact.kind])}</small>
                  </div>
                  <button
                    className="icon-action danger"
                    aria-label={`${t("remove")} ${contact.name}`}
                    onClick={() => removeContact(contact)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                <p className="family-contact-phone">{contact.phone}</p>
                {contact.notes && <p className="family-contact-notes">{contact.notes}</p>}
                <div className="family-contact-actions">
                  <a className="outline-button" href={`tel:${contact.phone}`}>
                    <Phone size={17} /> {t("call")}
                  </a>
                  {whatsapp && (
                    <a
                      className="outline-button"
                      href={`https://wa.me/${whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("whatsapp")}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="family-module-empty panel">
          <Users size={25} />
          <strong>{t("contactsEmpty")}</strong>
          <p>{t("contactDetail")}</p>
        </div>
      )}
    </section>
  );
}

export function PlacesModule({
  t,
  places,
  onChange,
}: {
  t: Translate;
  places: SavedPlace[];
  onChange: (places: SavedPlace[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [draft, setDraft] = useState<{
    name: string;
    address: string;
    latitude: string;
    longitude: string;
  }>({ name: "", address: "", latitude: "", longitude: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (query.trim().length < 2) {
      setError(t("placeSearchRequired"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      setResults(await openStreetMapProvider.search(query.trim()));
    } catch (searchError) {
      console.error("Could not search construction places.", searchError);
      setError(t("placeSearchError"));
    } finally {
      setBusy(false);
    }
  };

  const selectResult = (result: PlaceSearchResult) => {
    const firstName = result.displayName.split(",")[0]?.trim() ?? result.displayName;
    setDraft({
      name: firstName,
      address: result.displayName,
      latitude: String(result.latitude),
      longitude: String(result.longitude),
    });
  };

  const savePlace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = draft.name.trim();
    const address = draft.address.trim();
    const latitude = draft.latitude.trim() ? Number(draft.latitude) : null;
    const longitude = draft.longitude.trim() ? Number(draft.longitude) : null;
    if (!name) {
      setError(t("placeNameRequired"));
      return;
    }
    if (
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) ||
      ((latitude === null) !== (longitude === null))
    ) {
      setError(t("coordinatesError"));
      return;
    }
    const place: SavedPlace = {
      id: crypto.randomUUID(),
      name,
      address,
      latitude,
      longitude,
      category: "other",
    };
    onChange([place, ...places]);
    setDraft({ name: "", address: "", latitude: "", longitude: "" });
    setResults([]);
    setQuery("");
    setError("");
  };

  const removePlace = (place: SavedPlace) => {
    if (!window.confirm(t("confirmDelete"))) return;
    onChange(places.filter((item) => item.id !== place.id));
  };

  return (
    <section className="family-module">
      <div className="family-module-intro">
        <MapPin size={20} />
        <p>{t("mapDetail")}</p>
      </div>
      <form className="place-search-form panel" onSubmit={(event) => void search(event)}>
        <label className="field">
          <span>{t("placeSearch")}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("placeSearchPlaceholder")}
            maxLength={150}
            required
          />
        </label>
        <button className="btn btn-primary primary-button" disabled={busy}>
          <Search size={18} /> {busy ? t("searching") : t("searchPlace")}
        </button>
        <p className="field-hint">{t("mapProviderHint")}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {results.length > 0 && (
          <div className="place-search-results">
            {results.map((result) => (
              <button
                type="button"
                className="place-result"
                key={result.id}
                onClick={() => selectResult(result)}
              >
                <MapPin size={18} />
                <span><strong>{result.displayName.split(",")[0]}</strong><small>{result.displayName}</small></span>
              </button>
            ))}
          </div>
        )}
      </form>

      <form className="family-module-form panel" onSubmit={savePlace}>
        <h2>{t("saveLocation")}</h2>
        <div className="family-module-fields">
          <label className="field">
            <span>{t("locationName")}</span>
            <input
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              required
            />
          </label>
          <label className="field">
            <span>{t("placeAddress")}</span>
            <input
              value={draft.address}
              onChange={(event) => setDraft((current) => ({ ...current, address: event.target.value }))}
            />
          </label>
          <label className="field">
            <span>{t("latitude")}</span>
            <input
              type="number"
              min="-90"
              max="90"
              step="any"
              inputMode="decimal"
              value={draft.latitude}
              onChange={(event) => setDraft((current) => ({ ...current, latitude: event.target.value }))}
            />
          </label>
          <label className="field">
            <span>{t("longitude")}</span>
            <input
              type="number"
              min="-180"
              max="180"
              step="any"
              inputMode="decimal"
              value={draft.longitude}
              onChange={(event) => setDraft((current) => ({ ...current, longitude: event.target.value }))}
            />
          </label>
        </div>
        <button className="btn btn-primary primary-button" type="submit">
          <Plus size={18} /> {t("saveLocation")}
        </button>
      </form>

      {places.length ? (
        <div className="saved-place-list">
          {places.map((place) => {
            const embedUrl = openStreetMapProvider.getEmbedUrl(place);
            const directionsUrl = openStreetMapProvider.getDirectionsUrl(place);
            return (
              <article className="saved-place-card panel" key={place.id}>
                <div className="family-contact-heading">
                  <span className="secondary-icon"><MapPin size={20} /></span>
                  <div><strong>{place.name}</strong><small>{place.address}</small></div>
                  <button
                    className="icon-action danger"
                    aria-label={`${t("remove")} ${place.name}`}
                    onClick={() => removePlace(place)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                {embedUrl ? (
                  <iframe
                    className="place-map-frame"
                    src={embedUrl}
                    title={`${t("map")} — ${place.name}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <p className="field-hint">{t("placeNoCoordinates")}</p>
                )}
                <div className="family-contact-actions">
                  {directionsUrl && (
                    <a className="outline-button" href={directionsUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={17} /> {t("getDirections")}
                    </a>
                  )}
                  {place.address && (
                    <a
                      className="outline-button"
                      href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(place.address)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={17} /> {t("openMap")}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="family-module-empty panel">
          <MapPin size={25} />
          <strong>{t("placesEmpty")}</strong>
          <p>{t("mapDetail")}</p>
        </div>
      )}
    </section>
  );
}

export function DocumentsModule({
  t,
  documents,
  onChange,
}: {
  t: Translate;
  documents: FamilyDocument[];
  onChange: (documents: FamilyDocument[]) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const addDocument = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("file");
    const title = String(values.get("title") ?? "").trim();
    if (!(file instanceof File) || file.size === 0) {
      setError(t("documentChooseError"));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError(t("documentSizeError"));
      return;
    }
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const supportedImageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/avif",
      "image/bmp",
      "image/tiff",
      "image/heic",
      "image/heif",
    ];
    const supportedType =
      file.type === "application/pdf" ||
      supportedImageTypes.includes(file.type) ||
      ["doc", "docx", "xls", "xlsx"].includes(extension);
    if (!supportedType) {
      setError(t("documentTypeError"));
      return;
    }
    const id = crypto.randomUUID();
    const metadata: FamilyDocument = {
      id,
      title: title || file.name,
      category:
        (Object.keys(documentCategoryKeys) as FamilyDocument["category"][]).find(
          (category) => category === values.get("category"),
        ) ?? "other",
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      date: String(values.get("date") || dateToday()),
    };
    setBusy(true);
    try {
      await saveDocumentFile(id, file);
      onChange([metadata, ...documents]);
      form.reset();
      setError("");
    } catch (saveError) {
      console.error("Could not save a construction document.", saveError);
      setError(t("documentSaveError"));
    } finally {
      setBusy(false);
    }
  };

  const downloadDocument = async (document: FamilyDocument) => {
    try {
      const file = await getDocumentFile(document.id);
      if (!file) {
        setError(t("documentMissingError"));
        return;
      }
      const url = URL.createObjectURL(file);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = document.fileName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      console.error("Could not open a construction document.", downloadError);
      setError(t("documentReadError"));
    }
  };

  const removeDocument = async (document: FamilyDocument) => {
    if (!window.confirm(t("confirmDelete"))) return;
    try {
      await deleteDocumentFile(document.id);
      onChange(documents.filter((item) => item.id !== document.id));
      setError("");
    } catch (deleteError) {
      console.error("Could not remove a construction document.", deleteError);
      setError(t("documentDeleteError"));
    }
  };

  const formatFileSize = (size: number) => {
    const kilobytes = size / 1024;
    return kilobytes < 1024
      ? `${Math.max(1, Math.round(kilobytes))} KB`
      : `${(kilobytes / 1024).toFixed(1)} MB`;
  };

  return (
    <section className="family-module">
      <div className="family-module-intro">
        <FileText size={20} />
        <p>{t("documentDetail")}</p>
      </div>
      <form className="family-module-form panel" onSubmit={(event) => void addDocument(event)}>
        <h2>{t("addDocument")}</h2>
        <div className="family-module-fields">
          <label className="field">
            <span>{t("documentTitle")}</span>
            <input name="title" />
          </label>
          <label className="field">
            <span>{t("documentCategory")}</span>
            <select name="category" defaultValue="receipt">
              {(Object.keys(documentCategoryKeys) as FamilyDocument["category"][]).map((category) => (
                <option key={category} value={category}>{t(documentCategoryKeys[category])}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("date")}</span>
            <input name="date" type="date" defaultValue={dateToday()} />
          </label>
          <label className="field">
            <span>{t("documentFile")}</span>
            <input
              name="file"
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/tiff,image/heic,image/heif,.doc,.docx,.xls,.xlsx"
              required
            />
          </label>
        </div>
        <p className="field-hint">{t("documentLocalOnly")}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary primary-button" disabled={busy}>
          <Plus size={18} /> {busy ? t("saving") : t("addDocument")}
        </button>
      </form>

      {documents.length ? (
        <div className="document-list">
          {documents.map((document) => (
            <article className="document-card panel" key={document.id}>
              <span className="document-file-icon"><FileText size={21} /></span>
              <div className="document-copy">
                <strong>{document.title}</strong>
                <small>
                  {t(documentCategoryKeys[document.category])} · {document.date} · {formatFileSize(document.size)}
                </small>
                <small>{document.fileName}</small>
              </div>
              <button
                className="icon-action"
                aria-label={`${t("downloadDocument")} ${document.title}`}
                onClick={() => void downloadDocument(document)}
              >
                <ArrowDownToLine size={18} />
              </button>
              <button
                className="icon-action danger"
                aria-label={`${t("remove")} ${document.title}`}
                onClick={() => void removeDocument(document)}
              >
                <Trash2 size={18} />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="family-module-empty panel">
          <FileText size={25} />
          <strong>{t("documentsEmpty")}</strong>
          <p>{t("documentDetail")}</p>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {documents.length} {t("documents")}
      </span>
    </section>
  );
}

export function FinancialReportsModule({
  t,
  language,
  expenses,
  payments,
}: {
  t: Translate;
  language: Language;
  expenses: ExpenseReportRecord[];
  payments: PaymentReportRecord[];
}) {
  const endDefault = dateToday();
  const monthStart = `${endDefault.slice(0, 8)}01`;
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(endDefault);
  const [error, setError] = useState("");
  const dateRangeError = from > to ? t("reportDateError") : "";

  const report = useMemo(() => {
    const filteredExpenses = expenses.filter((item) => item.date >= from && item.date <= to);
    const filteredPayments = payments.filter((item) => item.date >= from && item.date <= to);
    const categories = new Map<string, number>();
    for (const expense of filteredExpenses) {
      categories.set(expense.category, (categories.get(expense.category) ?? 0) + expense.amount);
    }
    return {
      expenses: filteredExpenses,
      payments: filteredPayments,
      spent: filteredExpenses.reduce((sum, item) => sum + item.amount, 0),
      paid: filteredPayments.reduce((sum, item) => sum + item.amount, 0),
      categories: [...categories.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [expenses, from, payments, to]);

  const money = (amount: number) =>
    new Intl.NumberFormat(language === "hi" ? "hi-IN" : "en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);

  const exportCsv = () => {
    if (from > to) {
      setError(t("reportDateError"));
      return;
    }
    const escape = (value: string | number) =>
      `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      [t("reportType"), t("date"), t("title"), t("category"), t("person"), t("method"), t("amount")],
      ...report.expenses.map((item) => [
        t("expenses"), item.date, item.title, t(item.category as TranslationKey), item.person, "", item.amount,
      ]),
      ...report.payments.map((item) => [
        t("payments"), item.date, t("givePayment"), "", item.person, t(item.method as TranslationKey), item.amount,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(escape).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = `svarp-report-${from}-${to}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setError("");
  };

  const printReport = () => {
    if (from > to) {
      setError(t("reportDateError"));
      return;
    }
    window.print();
  };

  return (
    <section className="financial-report-view">
      <div className="family-module-intro">
        <FileText size={20} />
        <p>{t("reportDetail")}</p>
      </div>
      <section className="report-period panel">
        <label className="field">
          <span>{t("fromDate")}</span>
          <input
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setError("");
            }}
          />
        </label>
        <label className="field">
          <span>{t("toDate")}</span>
          <input
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setError("");
            }}
          />
        </label>
        <div className="report-actions no-print">
          <button className="outline-button" onClick={exportCsv}>{t("downloadCsv")}</button>
          <button className="btn btn-primary primary-button" onClick={printReport}>
            <Printer size={18} /> {t("printReport")}
          </button>
        </div>
        {(error || dateRangeError) && (
          <p className="form-error" role="alert">{error || dateRangeError}</p>
        )}
      </section>
      <div className="weekly-report-summary">
        <div className="mini-metric"><span>{t("amountSpentLabel")}</span><strong>{money(report.spent)}</strong></div>
        <div className="mini-metric"><span>{t("amountPaidLabel")}</span><strong>{money(report.paid)}</strong></div>
        <div className="mini-metric"><span>{t("recordCount")}</span><strong>{report.expenses.length + report.payments.length}</strong></div>
      </div>
      <div className="helper-note no-print">
        <FileText size={18} /><span>{t("notAnOutstandingBalance")}</span>
      </div>
      <section className="financial-report-section panel">
        <h2>{t("categorySummary")}</h2>
        {report.categories.length ? report.categories.map(([category, amount]) => (
          <div className="financial-report-row" key={category}>
            <span>{t(category as TranslationKey)}</span><strong>{money(amount)}</strong>
          </div>
        )) : <p className="muted-paragraph">{t("noExpenses")}</p>}
      </section>
      <div className="financial-report-records">
        <section className="financial-report-section panel">
          <h2>{t("allExpenses")} ({report.expenses.length})</h2>
          {report.expenses.length ? report.expenses.map((item) => (
            <div className="financial-report-row" key={item.id}>
              <span><strong>{item.title}</strong><small>{t(item.category as TranslationKey)} · {item.date}{item.person ? ` · ${item.person}` : ""}</small></span>
              <strong>{money(item.amount)}</strong>
            </div>
          )) : <p className="muted-paragraph">{t("noExpenses")}</p>}
        </section>
        <section className="financial-report-section panel">
          <h2>{t("paymentHistory")} ({report.payments.length})</h2>
          {report.payments.length ? report.payments.map((item) => (
            <div className="financial-report-row" key={item.id}>
              <span><strong>{item.person}</strong><small>{t(item.method as TranslationKey)} · {item.date}</small></span>
              <strong>{money(item.amount)}</strong>
            </div>
          )) : <p className="muted-paragraph">{t("noPayments")}</p>}
        </section>
      </div>
    </section>
  );
}
