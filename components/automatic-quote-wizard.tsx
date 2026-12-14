"use client";

import dynamic from "next/dynamic";
import { useActionState, useMemo, useState } from "react";
import { calculateQuote } from "@/app/(app)/soumissions/estimate-actions";
import type { Material } from "@/lib/estimate/calculate";
import { SQFT_PER_M2, polygonPlanAreaSqFt } from "@/lib/estimate/geometry";
import { parseDecimal } from "@/lib/estimate/number";
import type { StoredAnswers, StoredMeasurement } from "@/lib/estimate/storage";
import { formatNumber, formatPitch } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale, useT } from "@/lib/i18n/client";

const RoofTrace = dynamic(() => import("@/components/roof-trace").then((mod) => mod.RoofTrace), {
  ssr: false,
  loading: () => <div className="h-72 rounded-md bg-panel" />,
});

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

const materials = [
  ["shingle", "questions.shingle"],
  ["elastomer", "questions.elastomer"],
  ["tpo", "questions.tpo"],
  ["metal", "questions.metal"],
] as const satisfies ReadonlyArray<readonly [Material, MessageKey]>;

const qualityKey = {
  HIGH: "quality.HIGH",
  MEDIUM: "quality.MEDIUM",
  LOW: "quality.LOW",
  BASE: "quality.BASE",
} as const satisfies Record<string, MessageKey>;

function qualityMessage(value: string | null): MessageKey | null {
  if (!value) return null;

  const normalized = value.toUpperCase();
  return normalized in qualityKey ? qualityKey[normalized as keyof typeof qualityKey] : null;
}

const failureKey = {
  noKey: "measure.noKey",
  noCoverage: "measure.noCoverage",
  denied: "measure.denied",
  apiError: "measure.apiError",
} as const satisfies Record<NonNullable<StoredMeasurement["failure"]>, MessageKey>;

export function AutomaticQuoteWizard({
  submissionId,
  address,
  measurement,
  answers,
  jobType,
  hasCalculated,
  satelliteSrc,
  initialStep,
}: {
  submissionId: string;
  address: string;
  measurement: StoredMeasurement;
  answers: StoredAnswers | null;
  jobType: "ROOF_REPAIR" | "REPLACEMENT" | "INSPECTION";
  hasCalculated: boolean;
  satelliteSrc: string | null;
  initialStep: 1 | 2;
}) {
  const t = useT();
  const locale = useLocale();
  const [state, action, pending] = useActionState(calculateQuote, null);
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [localError, setLocalError] = useState(false);
  const [areaInput, setAreaInput] = useState(measurement.areaInput > 0 ? String(measurement.areaInput) : "");
  const [areaUnit, setAreaUnit] = useState(measurement.areaUnit);
  const [pitch, setPitch] = useState(String(answers?.pitchRise ?? measurement.pitchRise));
  const [faces, setFaces] = useState(String(measurement.faces));
  const [source, setSource] = useState(measurement.source);
  const [ring, setRing] = useState<Array<[number, number]>>(measurement.ring ?? []);
  const [material, setMaterial] = useState<Material>(answers?.material ?? "shingle");
  const [layers, setLayers] = useState(String(answers?.tearOffLayers ?? (jobType === "REPLACEMENT" ? 1 : 0)));
  const [storeys, setStoreys] = useState(String(answers?.storeys ?? 1));
  const [chimneys, setChimneys] = useState(String(answers?.chimneys ?? 0));
  const [skylights, setSkylights] = useState(String(answers?.skylights ?? 0));
  const [vents, setVents] = useState(String(answers?.vents ?? 0));
  const [dripEdge, setDripEdge] = useState(answers?.dripEdge ?? true);
  const [ventilation, setVentilation] = useState(answers?.ventilation ?? false);
  const [container, setContainer] = useState(answers?.container ?? jobType === "REPLACEMENT");
  const [permit, setPermit] = useState(answers?.permit ?? false);
  const [traceOpen, setTraceOpen] = useState(false);
  const tracedSqFt = useMemo(() => (ring.length >= 3 ? polygonPlanAreaSqFt(ring) : 0), [ring]);
  const wholeOnly = measurement.segments.length === 1 && measurement.segments[0]?.pitchDegrees === 0;
  const quality = qualityMessage(measurement.imageryQuality);
  const error = localError || (state && "error" in state);

  function switchUnit(next: "sqft" | "m2") {
    if (next === areaUnit) return;

    const current = parseDecimal(areaInput);
    setAreaUnit(next);

    if (current == null) return;

    const converted = next === "m2" ? current / SQFT_PER_M2 : current * SQFT_PER_M2;
    setAreaInput(String(Math.round(converted * 10) / 10));
  }

  function continueToQuestions() {
    const area = parseDecimal(areaInput);
    const rise = parseDecimal(pitch);
    const faceCount = parseDecimal(faces);
    const valid = area != null && area > 0 && rise != null && rise >= 0 && rise <= 24 && faceCount != null && faceCount >= 1 && faceCount <= 40;

    setLocalError(!valid);

    if (valid) setStep(2);
  }

  return (
    <form
      action={action}
      className="mt-6 max-w-3xl"
      onSubmit={(event) => {
        if (step !== 2) {
          event.preventDefault();
          continueToQuestions();
        }
      }}
    >
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="areaInput" value={areaInput} />
      <input type="hidden" name="areaUnit" value={areaUnit} />
      <input type="hidden" name="pitchRise" value={pitch} />
      <input type="hidden" name="faces" value={faces} />
      <input type="hidden" name="ring" value={ring.length >= 3 ? JSON.stringify(ring) : ""} />
      <input type="hidden" name="material" value={material} />
      <input type="hidden" name="tearOffLayers" value={layers} />
      <input type="hidden" name="storeys" value={storeys} />
      <input type="hidden" name="chimneys" value={chimneys} />
      <input type="hidden" name="skylights" value={skylights} />
      <input type="hidden" name="vents" value={vents} />
      <input type="hidden" name="dripEdge" value={dripEdge ? "1" : "0"} />
      <input type="hidden" name="ventilation" value={ventilation ? "1" : "0"} />
      <input type="hidden" name="container" value={container ? "1" : "0"} />
      <input type="hidden" name="permit" value={permit ? "1" : "0"} />

      {error ? (
        <p role="alert" className="mb-4 rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">
          {t("measure.invalid")}
        </p>
      ) : null}

      <section className={step === 1 ? "space-y-6" : "hidden"}>
        <div>
          <p className="text-sm font-medium text-ink-soft">{t("measure.step")}</p>
          <h2 className="mt-1 text-2xl font-semibold">{t("measure.title")}</h2>
        </div>
        <p>
          <span className="block text-sm text-ink-soft">{t("measure.address")}</span>
          {address}
        </p>
        {measurement.failure ? <p className="rounded-md border border-line bg-card px-3 py-2 text-sm">{t(failureKey[measurement.failure])}</p> : null}
        {measurement.segments.length > 0 ? (
          <p className="rounded-md border border-line bg-card px-3 py-2 text-sm">{t("measure.solarOk")}</p>
        ) : null}
        {wholeOnly ? <p className="text-sm text-ink-soft">{t("measure.wholeOnly")}</p> : null}
        {quality ? <p className="text-sm text-ink-soft">{t("measure.quality", { quality: t(quality) })}</p> : null}
        {measurement.imageryDate ? <p className="text-sm text-ink-soft">{t("measure.imageryOn", { date: measurement.imageryDate })}</p> : null}
        {satelliteSrc ? (
          <figure>
            <figcaption className="text-sm text-ink-soft">{t("measure.imagery")}</figcaption>
            {/* The session cookie has to travel with the image request. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={satelliteSrc} alt={t("measure.imagery")} className="mt-2 w-full max-w-xl rounded-md border border-line" />
          </figure>
        ) : null}
        {measurement.segments.length > 0 ? (
          <div className="overflow-x-auto rounded-md border border-line bg-card">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead className="border-b border-line text-ink-soft">
                <tr>
                  <th className="px-3 py-2 font-medium">{t("measure.segments")}</th>
                  <th className="px-3 py-2 font-medium">{t("measure.segmentArea")}</th>
                  <th className="px-3 py-2 font-medium">{t("measure.segmentPitch")}</th>
                  <th className="px-3 py-2 font-medium">{t("measure.segmentAzimuth")}</th>
                </tr>
              </thead>
              <tbody>
                {measurement.segments.map((segment, index) => (
                  <tr key={`${segment.azimuthDegrees}-${index}`} className="border-b border-line last:border-0">
                    <td className="px-3 py-2">{index + 1}</td>
                    <td className="px-3 py-2">
                      {formatNumber(segment.surfaceSqFt, locale, 0)} {t("measure.unitSqFt")}
                    </td>
                    <td className="px-3 py-2">{formatPitch(segment.pitchRise, locale)}</td>
                    <td className="px-3 py-2">{Math.round(segment.azimuthDegrees)}°</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium sm:col-span-2">
            {t("measure.area")}
            <span className="mt-1 block font-normal text-ink-soft">{t("measure.areaHint")}</span>
            <span className="mt-2 flex gap-2">
              <input value={areaInput} onChange={(event) => setAreaInput(event.target.value)} inputMode="decimal" className={fieldClass} />
              <span className="flex shrink-0 items-end gap-3 pb-2 text-sm font-normal">
                <label className="inline-flex items-center gap-1">
                  <input type="radio" checked={areaUnit === "sqft"} onChange={() => switchUnit("sqft")} />
                  {t("measure.unitSqFt")}
                </label>
                <label className="inline-flex items-center gap-1">
                  <input type="radio" checked={areaUnit === "m2"} onChange={() => switchUnit("m2")} />
                  {t("measure.unitM2")}
                </label>
              </span>
            </span>
          </label>
          <label className="block text-sm font-medium">
            {t("measure.pitch")}
            <span className="mt-1 block font-normal text-ink-soft">{t("measure.pitchHint")}</span>
            <input value={pitch} onChange={(event) => setPitch(event.target.value)} inputMode="decimal" className={fieldClass} />
          </label>
          <label className="block text-sm font-medium">
            {t("measure.faces")}
            <input value={faces} onChange={(event) => setFaces(event.target.value)} inputMode="numeric" className={fieldClass} />
          </label>
        </div>
        {measurement.latitude != null && measurement.longitude != null ? (
          <details
            className="rounded-md border border-line bg-card px-4 py-3"
            onToggle={(event) => setTraceOpen(event.currentTarget.open)}
          >
            <summary className="cursor-pointer text-sm font-medium">{t("measure.traceShow")}</summary>
            <p className="mt-2 text-sm text-ink-soft">{t("measure.traceHint")}</p>
            <div className="mt-3">
              {traceOpen ? (
                <RoofTrace latitude={measurement.latitude} longitude={measurement.longitude} ring={ring} onRing={setRing} />
              ) : (
                <div className="h-72 rounded-md bg-panel" />
              )}
            </div>
            <p className="mt-2 text-xs text-ink-soft">{t("measure.attribution")}</p>
            {tracedSqFt > 0 ? (
              <p className="mt-2 text-sm">{t("measure.traceArea", { area: formatNumber(tracedSqFt, locale, 0) })}</p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold"
                onClick={() => setRing([])}
              >
                {t("measure.traceClear")}
              </button>
              <button
                type="button"
                disabled={tracedSqFt <= 0}
                className="rounded-md bg-copper px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                onClick={() => {
                  setSource("trace");
                  setAreaUnit("sqft");
                  setAreaInput(String(Math.round(tracedSqFt)));
                }}
              >
                {t("measure.traceUse")}
              </button>
            </div>
          </details>
        ) : (
          <p className="text-sm text-ink-soft">{t("measure.noPosition")}</p>
        )}
        <button type="button" onClick={continueToQuestions} className="rounded-md bg-copper px-4 py-2 font-semibold text-white">
          {t("measure.continue")}
        </button>
      </section>

      <section className={step === 2 ? "space-y-6" : "hidden"}>
        <div>
          <p className="text-sm font-medium text-ink-soft">{t("questions.step")}</p>
          <h2 className="mt-1 text-2xl font-semibold">{t("questions.title")}</h2>
        </div>
        {hasCalculated ? <p className="text-sm text-ink-soft">{t("questions.replaceNote")}</p> : null}
        <fieldset>
          <legend className="text-sm font-medium">{t("questions.material")}</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {materials.map(([value, label]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-3 text-sm ${material === value ? "border-copper bg-card" : "border-line bg-white"}`}
              >
                <input type="radio" checked={material === value} onChange={() => setMaterial(value)} />
                {t(label)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {t("questions.layers")}
            <select value={layers} onChange={(event) => setLayers(event.target.value)} className={fieldClass}>
              <option value="0">{t("questions.layersNone")}</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            {t("questions.pitch")}
            <input value={pitch} onChange={(event) => setPitch(event.target.value)} inputMode="decimal" className={fieldClass} />
          </label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">{t("questions.storeys")}</legend>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            {(["1", "2", "3"] as const).map((value) => (
              <label key={value} className="inline-flex items-center gap-2">
                <input type="radio" checked={storeys === value} onChange={() => setStoreys(value)} />
                {t(value === "1" ? "questions.storey1" : value === "2" ? "questions.storey2" : "questions.storey3")}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <Count label={t("questions.chimneys")} value={chimneys} onChange={setChimneys} />
          <Count label={t("questions.skylights")} value={skylights} onChange={setSkylights} />
          <Count label={t("questions.vents")} value={vents} onChange={setVents} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <YesNo label={t("questions.dripEdge")} yes={t("questions.yes")} no={t("questions.no")} checked={dripEdge} onChange={setDripEdge} />
          <YesNo label={t("questions.ventilation")} yes={t("questions.yes")} no={t("questions.no")} checked={ventilation} onChange={setVentilation} />
          <YesNo label={t("questions.container")} yes={t("questions.yes")} no={t("questions.no")} checked={container} onChange={setContainer} />
          <YesNo label={t("questions.permit")} yes={t("questions.yes")} no={t("questions.no")} checked={permit} onChange={setPermit} />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setStep(1)} className="rounded-md border border-line bg-card px-4 py-2 font-semibold">
            {t("questions.back")}
          </button>
          <button type="submit" disabled={pending} className="rounded-md bg-copper px-4 py-2 font-semibold text-white disabled:opacity-60">
            {pending ? t("questions.calculating") : t("questions.calculate")}
          </button>
        </div>
      </section>
    </form>
  );
}

function Count({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} inputMode="numeric" min={0} className={fieldClass} />
    </label>
  );
}

function YesNo({
  label,
  yes,
  no,
  checked,
  onChange,
}: {
  label: string;
  yes: string;
  no: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-2 flex gap-4 text-sm">
        <label className="inline-flex items-center gap-2">
          <input type="radio" checked={checked} onChange={() => onChange(true)} />
          {yes}
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" checked={!checked} onChange={() => onChange(false)} />
          {no}
        </label>
      </div>
    </fieldset>
  );
}
