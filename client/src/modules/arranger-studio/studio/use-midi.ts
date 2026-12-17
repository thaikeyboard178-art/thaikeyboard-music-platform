/**
 * MT-05V2.R09 · MIDI keyboards through the browser's Web MIDI API.
 *
 * Access is asked only when the student presses "Kết nối đàn MIDI" (the browser shows its own permission prompt). A browser without
 * Web MIDI is told so: no button pretends to work there. Messages from the chosen input go to one listener at a time.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { MidiInputMessage } from "./performance";

export type MidiStatus = "unsupported" | "idle" | "asking" | "ready" | "denied";
export interface MidiInputInfo { readonly id: string; readonly name: string }

type Access = MIDIAccess;

export const midiSupported = () => typeof navigator !== "undefined" && typeof navigator.requestMIDIAccess === "function";

export function useMidiInputs() {
  const [status, setStatus] = useState<MidiStatus>(() => midiSupported() ? "idle" : "unsupported");
  const [inputs, setInputs] = useState<MidiInputInfo[]>([]);
  const [inputId, setInputId] = useState<string>("");
  const [error, setError] = useState("");
  const [errorName, setErrorName] = useState("");
  const access = useRef<Access | undefined>(undefined);
  const listener = useRef<((message: MidiInputMessage) => void) | undefined>(undefined);
  const attached = useRef<MIDIInput | undefined>(undefined);

  const refresh = useCallback(() => {
    const list = access.current ? [...access.current.inputs.values()].filter(input => input.state !== "disconnected")
      .map(input => ({ id: input.id, name: input.name?.trim() || "Thiết bị MIDI" })) : [];
    setInputs(list);
    setInputId(current => list.some(input => input.id === current) ? current : list[0]?.id ?? "");
  }, []);

  const connect = useCallback(async () => {
    if (!midiSupported()) return;
    setStatus("asking");
    setError("");
    setErrorName("");
    try {
      const granted = await navigator.requestMIDIAccess({ sysex: false });
      access.current = granted;
      granted.onstatechange = () => refresh();
      refresh();
      setStatus("ready");
    } catch (failure) {
      setStatus("denied");
      setErrorName((failure as Error)?.name ?? "");
      setError((failure as Error)?.message ?? "");
    }
  }, [refresh]);

  // Messages of the chosen input go to the current listener.
  useEffect(() => {
    const input = inputId && access.current ? access.current.inputs.get(inputId) : undefined;
    if (attached.current && attached.current !== input) attached.current.onmidimessage = null;
    attached.current = input;
    if (input) input.onmidimessage = event => {
      const data = (event as MIDIMessageEvent).data;
      if (data) listener.current?.({ data, timeStamp: event.timeStamp });
    };
    return () => { if (input) input.onmidimessage = null; };
  }, [inputId, inputs]);

  useEffect(() => () => {
    if (access.current) access.current.onstatechange = null;
    if (attached.current) attached.current.onmidimessage = null;
  }, []);

  const listen = useCallback((handler: ((message: MidiInputMessage) => void) | undefined) => { listener.current = handler; }, []);
  const inputName = inputs.find(input => input.id === inputId)?.name;
  return { status, inputs, inputId, setInputId, inputName, error, errorName, connect, listen };
}
