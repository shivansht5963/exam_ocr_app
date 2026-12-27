import { useState } from "react";
import { Cpu } from "lucide-react-native";
import { api, useData } from "./api";
import { singleFlight } from "./core";
import { Card, Row, Grow, H, Note, Btn, State } from "./ui";

const startBatch = singleFlight(() => api("/ai/start", {}));

export function Processing({ fallback }: { fallback?: any }) {
  const worker = useData("/ai/status", (v) => v.queue_depth > 0);
  const launchConfigured =
    useData("/health").data?.flags?.kaggle_launch_configured;
  const status = worker.data || fallback;
  const [launch, setLaunch] = useState("");
  const phase = status?.launch_state;
  const waiting = ["requested", "queued", "connecting"].includes(phase);
  const title =
    phase === "requested"
      ? "Requesting a GPU"
      : phase === "queued"
        ? "Waiting for a Kaggle GPU"
        : phase === "connecting"
          ? "Kaggle is starting the worker"
          : phase === "processing"
            ? "Processing scripts"
            : status?.workers_online
              ? "Workers online · " + status.workers_online
              : "Worker offline";

  const configured = phase
    ? phase !== "unconfigured"
    : launchConfigured === true;
  if (!status || worker.isError) return <State q={worker} />;
  return (
    <Card>
      <Row>
        <Cpu size={21} />
        <Grow>
          <H>{title}</H>
        </Grow>
      </Row>
      <Note>
        {status.queue_by_status?.QUEUED ?? status.queue_depth} queued ·{" "}
        {(status.queue_by_status?.CLAIMED || 0) +
          (status.queue_by_status?.RUNNING || 0)}{" "}
        active · Cloud text AI {status.cloud_ai_enabled ? "on" : "off"}
      </Note>
      {status.queue_depth > 0 &&
        !status.workers_online &&
        !configured &&
        (launchConfigured === false || phase === "unconfigured") && (
          <Note>
            Automatic processing is not configured. Ask the administrator to
            connect Kaggle or grade the script manually.
          </Note>
        )}
      {waiting && (
        <Note>
          {phase === "queued"
            ? "Kaggle has your request. Wait times vary with GPU availability."
            : "Your scripts are saved. You can leave this screen and return later."}
        </Note>
      )}
      {status.queue_depth > 0 &&
        !status.workers_online &&
        !waiting &&
        configured &&
        !worker.isError && (
          <>
            <Note>
              {phase === "failed"
                ? "The last launch failed. Check Kaggle access and GPU quota before retrying."
                : "Start once for all queued scripts. New scripts can use the same GPU while it stays online."}
            </Note>
            <Btn
              primary
              icon={Cpu}
              label="Start Processing"
              on={async () => {
                setLaunch("");
                const result = await startBatch();
                setLaunch(result.message);
                await worker.refetch();
              }}
            />
            {launch && !phase ? <Note>{launch}</Note> : null}
          </>
        )}
    </Card>
  );
}
