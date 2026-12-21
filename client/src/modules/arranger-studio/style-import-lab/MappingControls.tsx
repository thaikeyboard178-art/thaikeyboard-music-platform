import { useRef, type ChangeEvent } from "react";
import type { MappingRegistry } from "./mapping-registry";
import { familyName } from "./SoundAuditionPanel";
import { labInstrumentCatalog } from "./sound-pack";

export function downloadConfiguration(filename: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MappingControls({ registry, hasStyle, disabled, status, saveStyle, exportRegistry, importRegistry, exportStyle, importStyle, reset, updateVoice, reportError }: {
  registry: MappingRegistry;
  hasStyle: boolean;
  disabled: boolean;
  status: { readonly message: string; readonly error?: boolean };
  saveStyle: () => void;
  exportRegistry: () => void;
  importRegistry: (value: unknown) => void;
  exportStyle: () => void;
  importStyle: (value: unknown) => void;
  reset: () => void;
  updateVoice: (bank: string, instrument?: string) => void;
  reportError: (message: string) => void;
}) {
  const importRegistryRef = useRef<HTMLInputElement>(null);
  const importStyleRef = useRef<HTMLInputElement>(null);
  const voices = Object.entries(registry.voices).sort(([left], [right]) => left.localeCompare(right));
  const library = new Map<string, typeof labInstrumentCatalog[number][]>();
  for (const item of labInstrumentCatalog) {
    const group = library.get(item.family) ?? [];
    group.push(item);
    library.set(item.family, group);
  }

  function readJson(event: ChangeEvent<HTMLInputElement>, apply: (value: unknown) => void): void {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > 1024 * 1024) {
      reportError("Chọn cấu hình JSON nhỏ hơn 1 MiB.");
      return;
    }
    void file.text().then(text => apply(JSON.parse(text))).catch(error => {
      reportError(error instanceof SyntaxError ? "Không đọc được JSON của cấu hình." : error instanceof Error ? error.message : "Không đọc được cấu hình.");
    });
  }

  return <section id="style-configuration" className="panel configuration" aria-labelledby="configuration-heading">
    <h2 id="configuration-heading">Cấu hình Style và registry</h2>
    <p className="registry-note">Mapping mặc định chỉ nhớ lựa chọn âm sắc cho file nguồn này trên trình duyệt. Để đưa Style vào thư viện, dùng “Lưu Style…” ở thanh công cụ.</p>
    {status.message && <p className={status.error ? "error" : "configuration-status"} role={status.error ? "alert" : "status"}>{status.message}</p>}
    <div className="configuration-actions">
      <button type="button" onClick={saveStyle} disabled={!hasStyle || disabled} data-tip="Mapping" data-tip-body="Chỉ nhớ âm sắc và ánh xạ từng track cho file nguồn này trong trình duyệt. Không lưu Style vào thư viện.">Lưu mapping mặc định cho file này</button>
      <button type="button" onClick={exportStyle} disabled={!hasStyle || disabled}>Xuất cấu hình Style</button>
      <button type="button" onClick={() => importStyleRef.current?.click()} disabled={!hasStyle || disabled}>Nhập cấu hình Style</button>
      <button type="button" onClick={reset} disabled={!hasStyle || disabled}>Đặt lại mapping</button>
      <input ref={importStyleRef} aria-label="File cấu hình Style" type="file" accept=".json,application/json" hidden onChange={event => readJson(event, importStyle)} />
    </div>
    <details className="registry-panel">
      <summary>Voice Mapping Registry <small>{voices.length} voice · {Object.keys(registry.drums).length} kiểu kit đã lưu</small></summary>
      <p>Các mặc định áp dụng khi mở Style mới. Mapping đã lưu riêng theo Style được ưu tiên.</p>
      <div className="configuration-actions">
        <button type="button" onClick={exportRegistry}>Xuất registry</button>
        <button type="button" onClick={() => importRegistryRef.current?.click()}>Nhập registry</button>
        <input ref={importRegistryRef} aria-label="File Voice Mapping Registry" type="file" accept=".json,application/json" hidden onChange={event => readJson(event, importRegistry)} />
      </div>
      {voices.length > 0 && <ul className="registry-voices">
        {voices.map(([bank, id]) => <li key={bank}>
          <strong>{bank}</strong>
          <select value={id} aria-label={`Âm sắc mặc định cho bank ${bank}`} onChange={event => updateVoice(bank, event.target.value)}>
            {!labInstrumentCatalog.some(item => item.id === id) && <option value={id} disabled>{id} · chưa có trong kho âm sắc</option>}
            {Array.from(library, ([family, group]) => <optgroup key={family} label={familyName(family)}>
              {group.map(item => <option value={item.id} key={item.id}>{item.displayName}</option>)}
            </optgroup>)}
          </select>
          <button type="button" aria-label={`Gỡ mặc định cho bank ${bank}`} onClick={() => updateVoice(bank)}>Gỡ</button>
        </li>)}
      </ul>}
    </details>
  </section>;
}
