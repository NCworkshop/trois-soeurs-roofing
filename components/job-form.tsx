"use client";

import { useActionState, useState } from "react";
import { createJobAction } from "@/app/(app)/chantiers/actions";
import { useT } from "@/lib/i18n/client";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

type AddressOption = { id: string; label: string };
type ClientOption = { id: string; name: string; addresses: AddressOption[] };

const jobTypes = ["ROOF_REPAIR", "REPLACEMENT", "INSPECTION"] as const;
const priorities = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

export function JobForm({ clients }: { clients: ClientOption[] }) {
  const t = useT();
  const [state, action, pending] = useActionState(createJobAction, null);
  const [mode, setMode] = useState<"existing" | "new">(clients.length > 0 ? "existing" : "new");
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const selected = clients.find((client) => client.id === clientId);
  const [addressMode, setAddressMode] = useState<"existing" | "new">(
    selected && selected.addresses.length > 0 ? "existing" : "new",
  );
  const [addressId, setAddressId] = useState(selected?.addresses[0]?.id ?? "");
  const [fields, setFields] = useState({
    name: "",
    email: "",
    phone: "",
    street: "",
    city: "",
    postalCode: "",
    type: "",
    priority: "NORMAL",
    description: "",
  });

  function setField(name: keyof typeof fields, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  function chooseClient(id: string) {
    setClientId(id);
    const next = clients.find((client) => client.id === id);

    if (next && next.addresses.length > 0) {
      setAddressMode("existing");
      setAddressId(next.addresses[0].id);
      return;
    }

    setAddressMode("new");
    setAddressId("");
  }

  const showNewAddress = mode === "new" || addressMode === "new";

  return (
    <form action={action} className="mt-8 max-w-2xl space-y-6">
      {state?.error ? (
        <p role="alert" className="rounded-md border border-line bg-card px-3 py-2 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}

      <input type="hidden" name="clientMode" value={mode} />
      <input type="hidden" name="addressMode" value={mode === "new" ? "new" : addressMode} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t("jobs.chooseClient")}</legend>
        {clients.length > 0 ? (
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="radio"
                name="clientModeChoice"
                checked={mode === "existing"}
                onChange={() => setMode("existing")}
              />
              {t("jobs.existingClient")}
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="radio" name="clientModeChoice" checked={mode === "new"} onChange={() => setMode("new")} />
              {t("jobs.newClient")}
            </label>
          </div>
        ) : null}

        {mode === "existing" ? (
          <select
            name="clientId"
            value={clientId}
            onChange={(event) => chooseClient(event.target.value)}
            className={fieldClass}
          >
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("jobs.name")} name="name" autoComplete="name" value={fields.name} onChange={(value) => setField("name", value)} />
            <Field label={t("jobs.email")} name="email" type="email" autoComplete="email" value={fields.email} onChange={(value) => setField("email", value)} />
            <Field label={t("jobs.phone")} name="phone" type="tel" autoComplete="tel" value={fields.phone} onChange={(value) => setField("phone", value)} />
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t("jobs.chooseAddress")}</legend>
        {mode === "existing" && selected && selected.addresses.length > 0 ? (
          <div className="space-y-3">
            <label className="block text-sm">
              <input
                type="radio"
                name="addressChoice"
                checked={addressMode === "existing"}
                onChange={() => setAddressMode("existing")}
              />{" "}
              {t("jobs.savedAddress")}
            </label>
            {addressMode === "existing" ? (
              <select
                name="addressId"
                value={addressId}
                onChange={(event) => setAddressId(event.target.value)}
                className={fieldClass}
              >
                {selected.addresses.map((address) => (
                  <option key={address.id} value={address.id}>
                    {address.label}
                  </option>
                ))}
              </select>
            ) : null}
            <label className="block text-sm">
              <input
                type="radio"
                name="addressChoice"
                checked={addressMode === "new"}
                onChange={() => setAddressMode("new")}
              />{" "}
              {t("jobs.newAddress")}
            </label>
          </div>
        ) : null}
        {showNewAddress ? <AddressFields fields={fields} setField={setField} /> : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {t("jobs.type")}
          <select name="type" value={fields.type} onChange={(event) => setField("type", event.target.value)} required className={fieldClass}>
            <option value="" disabled>
              {t("jobs.choose")}
            </option>
            {jobTypes.map((type) => (
              <option key={type} value={type}>
                {t(`jobType.${type}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {t("jobs.priority")}
          <select name="priority" value={fields.priority} onChange={(event) => setField("priority", event.target.value)} className={fieldClass}>
            {priorities.map((priority) => (
              <option key={priority} value={priority}>
                {t(`priority.${priority}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block text-sm font-medium">
        {t("jobs.description")}
        <textarea
          name="description"
          required
          rows={5}
          value={fields.description}
          onChange={(event) => setField("description", event.target.value)}
          className={fieldClass}
        />
      </label>

      <label className="block text-sm font-medium">
        {t("jobs.photos")}
        <input
          name="photos"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="mt-2 block w-full text-sm"
        />
        <span className="mt-1 block font-normal text-ink-soft">{t("jobs.photosHint")}</span>
      </label>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-copper px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {pending ? t("jobs.saving") : t("jobs.save")}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  value,
  onChange,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
      />
    </label>
  );
}

function AddressFields({
  fields,
  setField,
}: {
  fields: { street: string; city: string; postalCode: string };
  setField: (name: "street" | "city" | "postalCode", value: string) => void;
}) {
  const t = useT();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium sm:col-span-2">
        {t("jobs.street")}
        <input
          name="street"
          autoComplete="street-address"
          value={fields.street}
          onChange={(event) => setField("street", event.target.value)}
          className={fieldClass}
        />
      </label>
      <Field label={t("jobs.city")} name="city" autoComplete="address-level2" value={fields.city} onChange={(value) => setField("city", value)} />
      <Field label={t("jobs.postalCode")} name="postalCode" autoComplete="postal-code" value={fields.postalCode} onChange={(value) => setField("postalCode", value)} />
    </div>
  );
}
