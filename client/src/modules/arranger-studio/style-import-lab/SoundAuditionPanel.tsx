import { useId, useMemo, useState } from "react";
import { labInstrumentCatalog } from "./sound-pack";

export interface AuditionRequest {
  readonly instrumentId: string;
  readonly hit?: string;
  readonly articulation?: string;
  readonly rootMidi?: number;
  readonly velocity?: number;
}

const familyLabels: Readonly<Record<string, string>> = {
  piano: "Piano", "electric-piano": "Piano điện", keyboard: "Phím điện", organ: "Organ",
  guitar: "Guitar", "acoustic-guitar": "Guitar acoustic", "electric-guitar": "Guitar điện",
  bass: "Bass", strings: "Dây", brass: "Kèn đồng", woodwind: "Kèn gỗ", synth: "Synth",
  drums: "Trống", drum: "Trống", percussion: "Bộ gõ",
};

export function familyName(family: string): string {
  return familyLabels[family] ?? family;
}

function searchText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
}

export function SoundAuditionPanel({ play, sounding, stop, error }: {
  readonly play: (request: AuditionRequest) => void;
  readonly sounding?: AuditionRequest;
  readonly stop: () => void;
  readonly error?: string;
}) {
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState("");
  const searchId = useId();
  const families = useMemo(() => [...new Set(labInstrumentCatalog.map(item => item.family))], []);
  const query = searchText(search);
  const visible = labInstrumentCatalog.filter(item => (!family || item.family === family) &&
    (!query || searchText(`${item.id} ${item.displayName} ${familyName(item.family)}`).includes(query)));

  return <section id="sound-library" className="panel sound-library" aria-labelledby="sound-library-heading">
    <header className="panel-heading">
      <div><h2 id="sound-library-heading">Kho âm sắc</h2><p>Nghe từng âm sắc trước khi gán vào track.</p></div>
      {sounding && <button type="button" onClick={stop}>Dừng nghe âm sắc</button>}
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="library-filters">
      <label htmlFor={searchId}>Tìm âm sắc<input id={searchId} type="search" placeholder="Ví dụ Rhodes, guitar…" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label>Nhóm nhạc cụ<select aria-label="Nhóm nhạc cụ" value={family} onChange={event => setFamily(event.target.value)}>
        <option value="">Tất cả nhóm</option>
        {families.map(value => <option value={value} key={value}>{familyName(value)}</option>)}
      </select></label>
      <span role="status" className="library-count">{visible.length}/{labInstrumentCatalog.length} âm sắc</span>
    </div>
    {visible.length === 0 ? <p className="section-empty">Không tìm thấy âm sắc phù hợp.</p> :
      <ul className="library-results" aria-label="Danh sách âm sắc">
        {visible.map(item => <li key={item.id} className="library-instrument">
          <div><strong>{item.displayName}</strong><small>{familyName(item.family)}{item.keyRange ? ` · MIDI ${item.keyRange.join("–")}` : ""}</small></div>
          <button type="button" className="audition-instrument" aria-label={`Nghe thử ${item.displayName}`}
            aria-pressed={sounding?.instrumentId === item.id && !sounding.hit && !sounding.articulation}
            onClick={() => play({ instrumentId: item.id })}>Nghe</button>
        </li>)}
      </ul>}
    {import.meta.env.PROD && <a className="library-credits" href="./CREDITS.md" target="_blank" rel="noreferrer">Nguồn âm sắc và giấy phép</a>}
  </section>;
}
