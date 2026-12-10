import { CatalogError, rightsBases, styleDocumentSchemaVersion, type RightsInfo, type StyleDocument } from "../model";

/**
 * What the server accepts as a Style document. The browser is not trusted: the shape is checked here, unknown top-level keys are
 * dropped, and the rights confirmation is stamped with the signed-in administrator (never taken from the request).
 * Deep checks of the engine Style stay in `validateStyle`; this guards the fields every later step reads without a try/catch.
 */
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

export function parseDocument(value: unknown): StyleDocument {
  const problems: string[] = [];
  const need = (ok: boolean, message: string) => { if (!ok) problems.push(message); };
  need(isObject(value), "document phải là một đối tượng.");
  const doc = isObject(value) ? value : {};
  need(isNumber(doc.schemaVersion), "document.schemaVersion phải là số.");
  const meta = isObject(doc.meta) ? doc.meta : {};
  need(isText(meta.name) && isText(meta.description) && isTexts(meta.tags) && isNumber(meta.defaultTempoBpm), "document.meta thiếu name/description/tags/defaultTempoBpm hợp lệ.");
  const meter = isObject(meta.meter) ? meta.meter : {};
  need(isNumber(meter.numerator) && isNumber(meter.denominator), "document.meta.meter cần numerator và denominator.");
  need(isObject(doc.style), "document.style phải là một đối tượng.");
  const mixer = isObject(doc.mixer) ? doc.mixer : {};
  need(isNumber(mixer.masterGainDb) && isObject(mixer.tracks), "document.mixer cần masterGainDb và tracks.");
  need(isText(doc.defaultChords), "document.defaultChords phải là chuỗi.");
  need(Array.isArray(doc.soundRefs) && doc.soundRefs.every(ref => isObject(ref) && isText(ref.packId) && isText(ref.packRevision) && isText(ref.instrumentId) && isText(ref.instrumentRevision) && isTexts(ref.trackIds)),
    "document.soundRefs không hợp lệ.");
  const source = isObject(doc.source) ? doc.source : {};
  need(source.kind === "yamaha-sff" || source.kind === "native", "document.source.kind không hợp lệ.");
  need([source.format, source.fileName, source.sha256, source.importedAt].every(item => item === undefined || isText(item)), "document.source có trường không phải chuỗi.");
  const rights = isObject(doc.rights) ? doc.rights : {};
  need((rights.basis === null || (isText(rights.basis) && (rightsBases as readonly string[]).includes(rights.basis))) && isText(rights.statement) && typeof rights.confirmed === "boolean",
    "document.rights cần basis, statement, confirmed hợp lệ.");
  need(isTexts(doc.warnings), "document.warnings phải là danh sách chuỗi.");
  const authoring = doc.authoring;
  need(authoring === undefined || (isObject(authoring) && isText(authoring.sourceSha256) && isObject(authoring.sections) && isObject(authoring.tracks)), "document.authoring không hợp lệ.");
  if (problems.length) throw new CatalogError("invalid", "Tài liệu Style gửi lên không đúng định dạng.", problems);
  return {
    schemaVersion: doc.schemaVersion as typeof styleDocumentSchemaVersion, meta: doc.meta as StyleDocument["meta"], style: doc.style as StyleDocument["style"],
    mixer: doc.mixer as StyleDocument["mixer"], defaultChords: doc.defaultChords as string, soundRefs: doc.soundRefs as StyleDocument["soundRefs"],
    source: doc.source as StyleDocument["source"], rights: doc.rights as RightsInfo, warnings: doc.warnings as string[],
    ...(authoring === undefined ? {} : { authoring: authoring as unknown as NonNullable<StyleDocument["authoring"]> }),
  };
}

/** The administrator who saves a confirmed statement is the one who confirms it, at the server's time. */
export function stampRights(document: StyleDocument, adminId: string, at: string): StyleDocument {
  const { confirmedBy: _by, confirmedAt: _at, ...rights } = document.rights;
  return { ...document, rights: document.rights.confirmed ? { ...rights, confirmedBy: adminId, confirmedAt: at } : rights };
}
