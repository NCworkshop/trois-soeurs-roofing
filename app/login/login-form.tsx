"use client";

import { useActionState } from "react";
import { loginAction } from "./actions";
import { useT } from "@/lib/i18n/client";

const fieldClass =
  "mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper";

export function LoginForm() {
  const t = useT();
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <form action={action} className="mt-8 space-y-4">
      {state?.error ? (
        <p role="alert" className="rounded-md border border-line bg-white px-3 py-2 text-sm text-copper">
          {t(state.error)}
        </p>
      ) : null}
      <div>
        <label htmlFor="username" className="text-sm font-medium">
          {t("login.username")}
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          required
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="password" className="text-sm font-medium">
          {t("login.password")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={fieldClass}
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-md bg-copper px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {pending ? t("login.pending") : t("login.submit")}
      </button>
    </form>
  );
}
