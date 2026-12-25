"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n/provider";

/** How often a picture from the camera is read. */
const READ_EVERY_MS = 150;

/** Opens the camera, reads one QR code and hands its text back. */
export function TicketScanner({
  onCode,
  onClose,
}: {
  onCode: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  }, [onCode]);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    const canvas = document.createElement("canvas");

    function read() {
      const source = video.current;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (source && context && source.videoWidth) {
        canvas.width = source.videoWidth;
        canvas.height = source.videoHeight;
        context.drawImage(source, 0, 0);
        const picture = context.getImageData(0, 0, canvas.width, canvas.height);
        const answer = jsQR(picture.data, picture.width, picture.height);
        if (answer?.data) {
          found.current(answer.data);
          return;
        }
      }
      timer = window.setTimeout(read, READ_EVERY_MS);
    }

    async function start() {
      try {
        // Missing on a page that is not served over https, apart from localhost.
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stopped || !video.current) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        video.current.srcObject = opened;
        await video.current.play();
        read();
      } catch {
        if (!stopped) setBlocked(true);
      }
    }
    void start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <dialog ref={dialog} className="ticket-scanner" aria-labelledby="scan-title" onClose={onClose}>
      <h2 id="scan-title">{t("scan.title")}</h2>
      {blocked ? (
        <p role="alert">{t("scan.noCamera")}</p>
      ) : (
        <>
          <video ref={video} muted playsInline />
          <p>{t("scan.hint")}</p>
        </>
      )}
      <button type="button" className="button secondary" onClick={onClose}>
        {t("scan.close")}
      </button>
    </dialog>
  );
}
