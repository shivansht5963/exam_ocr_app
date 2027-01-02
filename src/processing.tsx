import { useState } from "react";
import { Cpu } from "lucide-react-native";
import { api, useData } from "./api";
import { Card, Row, Grow, H, Note, Btn, State } from "./ui";

const launches = new Map<string, Promise<any>>();
function startBatch(path: string) {
  if (!launches.has(path))
    launches.set(path, api(path, {}).finally(() => launches.delete(path)));
  return launches.get(path)!;
}

export function Processing({ fallback, examId }: { fallback?: any; examId?: string }) {
  const worker = useData("/ai/status", (v) => v.queue_depth > 0 || v.launch_state === "processing");
  const health = useData("/health").data?.flags;
  const status = worker.data || fallback;
  const [launch, setLaunch] = useState("");
  const phase = status?.launch_state;
  const hf = status?.ocr_provider === "huggingface";
  const provider = hf ? "Hugging Face" : status?.ocr_provider === "modal" ? "Modal" : "Kaggle";
  const busy = !!status?.workers_online || ["requested","queued","connecting","processing"].includes(phase);
  const configured = phase ? phase !== "unconfigured" : health?.kaggle_launch_configured === true;
  const title = phase === "requested" ? "Requesting a GPU"
    : phase === "queued" ? "Waiting for a " + provider + " GPU"
    : phase === "connecting" ? provider + " is starting the worker"
    : phase === "processing" ? "Processing scripts"
    : phase === "quota" ? "GPU allowance reached"
    : phase === "failed" ? "Processing paused"
    : status?.workers_online ? "Workers online · " + status.workers_online
    : !status?.queue_depth ? "Queue empty" : configured ? "Ready to process" : "Worker offline";
  if (!status || worker.isError) return <State q={worker} />;
  const scope = hf && examId ? "?exam_id=" + encodeURIComponent(examId) : "";
  const start = async (fallback = false) => {
    setLaunch("");
    const result = await startBatch("/ai/start" + scope + (fallback ? "&provider=kaggle" : ""));
    setLaunch(result.message);
    await worker.refetch();
  };
  const pending = status.queue_depth > 0 && !busy;
  return (
    <Card>
      <Row><Cpu size={21} /><Grow><H>{title}</H></Grow></Row>
      <Note>
        {provider} · {status.queue_by_status?.QUEUED ?? status.queue_depth} queued ·{" "}
        {(status.queue_by_status?.CLAIMED || 0) + (status.queue_by_status?.RUNNING || 0)} active
        {" · "}Cloud text AI {status.cloud_ai_enabled ? "on" : "off"}
      </Note>
      {status.launch_message ? <Note>{status.launch_message}</Note> : null}
      {busy && <Note>{phase === "queued"
        ? provider + " has your request. Wait times vary with GPU availability."
        : "Your scripts are saved. You can leave this screen and return later."}</Note>}
      {pending && !configured && <Note>Automatic processing is unavailable. Contact the administrator or grade manually.</Note>}
      {pending && configured && hf && !examId && <Note>Open a script to start processing only its exam.</Note>}
      {pending && configured && (!hf || !!examId) && <>
        <Note>{hf ? "Only queued handwriting for this exam will go to the private Space. Check that you have permission to share the scans."
          : "Start once for all queued scripts. New scripts can use the same GPU while it stays online."}</Note>
        <Btn primary icon={Cpu} label="Start Processing" on={() => start()} />
        {hf && status.kaggle_fallback && ["quota","failed"].includes(phase) &&
          <Btn label="Use Kaggle for this exam" confirm on={() => start(true)} />}
      </>}
      {launch && !busy ? <Note>{launch}</Note> : null}
    </Card>
  );
}
