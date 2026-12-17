/**
 * MT-05V2.R10 · Microphones and audio interfaces through getUserMedia.
 *
 * The browser asks for the microphone only when the student presses "Cho phép micro". Processing the browser would add for calls
 * (echo cancellation, noise suppression, automatic gain) is turned off: it would change the sound of an instrument or a voice.
 * The stream is stopped when the Studio closes.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { captureSupported } from "./capture";

export type AudioInputStatus = "unsupported" | "idle" | "asking" | "ready" | "denied";
export interface AudioInputInfo { readonly id: string; readonly name: string }

const constraints = (deviceId?: string): MediaStreamConstraints => ({
  audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 } },
  video: false,
});

export function useAudioInput() {
  const [status, setStatus] = useState<AudioInputStatus>(() => captureSupported() ? "idle" : "unsupported");
  const [devices, setDevices] = useState<AudioInputInfo[]>([]);
  const [deviceId, setDeviceIdState] = useState("");
  const [error, setError] = useState("");
  /** Name of the browser error behind a "denied" status (NotAllowedError, NotFoundError, NotReadableError…). */
  const [errorName, setErrorName] = useState("");
  const stream = useRef<MediaStream | undefined>(undefined);
  const [current, setCurrent] = useState<MediaStream>();

  const close = useCallback(() => {
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = undefined;
    setCurrent(undefined);
  }, []);

  const list = useCallback(async () => {
    const all = await navigator.mediaDevices.enumerateDevices();
    const inputs = all.filter(device => device.kind === "audioinput" && device.deviceId !== "default" && device.deviceId !== "communications")
      .map((device, index) => ({ id: device.deviceId, name: device.label.trim() || `Micro ${index + 1}` }));
    setDevices(inputs);
    return inputs;
  }, []);

  const open = useCallback(async (id?: string) => {
    close();
    const opened = await navigator.mediaDevices.getUserMedia(constraints(id));
    stream.current = opened;
    setCurrent(opened);
    const chosen = opened.getAudioTracks()[0]?.getSettings().deviceId ?? id ?? "";
    setDeviceIdState(chosen);
    return opened;
  }, [close]);

  const connect = useCallback(async () => {
    if (!captureSupported()) return;
    setStatus("asking");
    setError("");
    setErrorName("");
    try {
      await open();
      await list();
      setStatus("ready");
    } catch (failure) {
      close();
      setStatus("denied");
      setErrorName((failure as Error)?.name ?? "");
      setError((failure as Error)?.message ?? "");
    }
  }, [open, list, close]);

  const setDeviceId = useCallback(async (id: string): Promise<MediaStream | undefined> => {
    try {
      const opened = await open(id);
      setError("");
      return opened;
    } catch (failure) {
      setError((failure as Error)?.message ?? "");
      return undefined;
    }
  }, [open]);

  useEffect(() => {
    if (status !== "ready") return undefined;
    const changed = () => { void list(); };
    navigator.mediaDevices.addEventListener("devicechange", changed);
    return () => navigator.mediaDevices.removeEventListener("devicechange", changed);
  }, [status, list]);

  useEffect(() => close, [close]);

  const track = current?.getAudioTracks()[0];
  const deviceName = devices.find(device => device.id === deviceId)?.name ?? track?.label ?? "";
  /** Input latency the browser reports for the device (seconds), when it does. */
  const inputLatency = () => {
    const latency = (track?.getSettings() as MediaTrackSettings & { latency?: number } | undefined)?.latency;
    return typeof latency === "number" && Number.isFinite(latency) && latency >= 0 && latency < 1 ? latency : 0;
  };
  /** The stream open right now, also between a state change and the next render (the recording engine needs it at once). */
  const getStream = useCallback(() => stream.current, []);
  return { status, devices, deviceId, setDeviceId, deviceName, error, errorName, connect, stream: current, getStream, inputLatency };
}
