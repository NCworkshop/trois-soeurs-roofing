import {
  DEFAULT_LIVE_MODEL,
  DEFAULT_RESPONSES_MODEL,
  DEFAULT_VOICE,
  type AssistantVoice,
  type LiveModel,
} from "./catalog";
import { toolAllowed } from "./policy";

export type AssistantLocale = "fr" | "en";

export type LiveSessionInput = {
  model?: LiveModel;
  voice?: AssistantVoice;
  responsesModel?: string;
  locale: AssistantLocale;
  sdp: string;
  role?: string;
};

const tools = [
  {
    type: "function",
    name: "search_clients",
    description: "Find clients by name, email, city or phone. Read-only.",
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Name, email, phone or city." } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "search_jobs",
    description: "Find chantiers (jobs) by client name, city or status. Read-only.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        status: { type: "string", enum: ["DRAFT", "SUBMITTED", "SENT", "WON", "LOST", ""] },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "read_quote_total",
    description: "Read an existing soumission total. Read-only. Does not change anything.",
    parameters: {
      type: "object",
      properties: {
        submissionId: { type: "string" },
        jobId: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "prepare_quote",
    description:
      "Prepare a soumission from dictated measurements. Does NOT save. Returns a confirmation id. Call confirm_pending only after the user clearly agrees.",
    parameters: {
      type: "object",
      properties: {
        jobId: { type: "string" },
        clientName: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        street: { type: "string" },
        city: { type: "string" },
        postalCode: { type: "string" },
        description: { type: "string" },
        material: { type: "string", enum: ["shingle", "elastomer", "tpo", "metal"] },
        area: { type: "number" },
        areaUnit: { type: "string", enum: ["sqft", "m2"] },
        pitchRise: { type: "number", description: "Pitch as x in x/12." },
        faces: { type: "number" },
        tearOffLayers: { type: "number" },
        storeys: { type: "number", enum: [1, 2, 3] },
        chimneys: { type: "number" },
        skylights: { type: "number" },
        vents: { type: "number" },
        dripEdge: { type: "boolean" },
        ventilation: { type: "boolean" },
        container: { type: "boolean" },
        permit: { type: "boolean" },
      },
      required: ["material", "area", "pitchRise", "faces"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "prepare_adjustment",
    description:
      "Prepare an edit to quantities, unit prices or margin on an existing soumission. Does NOT save until confirm_pending.",
    parameters: {
      type: "object",
      properties: {
        submissionId: { type: "string" },
        marginPercent: { type: "number" },
        lines: {
          type: "array",
          items: {
            type: "object",
            properties: {
              code: { type: "string" },
              quantity: { type: "number" },
              unitPriceDollars: { type: "number" },
            },
            required: ["code"],
            additionalProperties: false,
          },
        },
      },
      required: ["submissionId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "prepare_send",
    description: "Prepare sending a soumission by email. Does NOT send until confirm_pending.",
    parameters: {
      type: "object",
      properties: { submissionId: { type: "string" } },
      required: ["submissionId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "confirm_pending",
    description: "Apply a prepared action after the user explicitly says yes, or after they confirm on screen.",
    parameters: {
      type: "object",
      properties: { confirmationId: { type: "string" } },
      required: ["confirmationId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "cancel_pending",
    description: "Discard a prepared action when the user says no.",
    parameters: {
      type: "object",
      properties: { confirmationId: { type: "string" } },
      required: ["confirmationId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "navigate",
    description: "Open a page of this company's dashboard. path is an app path such as /chantiers or /reglages.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "focus_field",
    description: "Scroll to and highlight a named control on the current page.",
    parameters: {
      type: "object",
      properties: { target: { type: "string" } },
      required: ["target"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "fill_field",
    description: "Type a value into a named field on the current page.",
    parameters: {
      type: "object",
      properties: { target: { type: "string" }, value: { type: "string" } },
      required: ["target", "value"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "click_button",
    description: "Press a named button on the current page.",
    parameters: {
      type: "object",
      properties: { target: { type: "string" } },
      required: ["target"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "punch_in",
    description: "Punch in on a chantier the user is allowed to see.",
    parameters: {
      type: "object",
      properties: { jobId: { type: "string" } },
      required: ["jobId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "punch_out",
    description: "Punch out of a chantier.",
    parameters: {
      type: "object",
      properties: { jobId: { type: "string" } },
      required: ["jobId"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "log_work",
    description: "Save a work note, and optionally a material quantity, on a chantier.",
    parameters: {
      type: "object",
      properties: {
        jobId: { type: "string" },
        body: { type: "string" },
        lineCode: { type: "string" },
        customName: { type: "string" },
        quantity: { type: "string" },
      },
      required: ["jobId", "body"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "create_user",
    description: "Prepare a new employee account. Does not create it until the user taps Confirmer. Never repeat the password.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        username: { type: "string" },
        password: { type: "string" },
        role: { type: "string", enum: ["ADMIN", "FOREMAN", "EMPLOYEE"] },
        hourly: { type: "string" },
      },
      required: ["name", "username", "password", "role", "hourly"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "set_user_active",
    description: "Activate or deactivate an existing account. Deactivation waits for the Confirmer button.",
    parameters: {
      type: "object",
      properties: { userId: { type: "string" }, active: { type: "boolean" } },
      required: ["userId", "active"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "read_settings",
    description: "Read every Réglages value for this company. Does not return API keys or mailbox passwords.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    type: "function",
    name: "update_settings",
    description:
      "Update Réglages fields for this company. fields is an array of {key, value}. Keys include name, rbqNumber, tpsNumber, tvqNumber, locale, tutorialSeen, relaunchTutorial, model, voice, responsesModel, storeTranscripts, mailboxProvider (gmail, microsoft, imap, disconnect), mailEmail, mailUsername, imapHost, imapPort, smtpHost, smtpPort, and any pricing path such as marginPercent or wastePercent.simple. Report the returned old-to-new list. Never pass an API key or a password; focus openai-key or mail-password instead.",
    parameters: {
      type: "object",
      properties: {
        fields: {
          type: "array",
          items: {
            type: "object",
            properties: { key: { type: "string" }, value: { type: "string" } },
            required: ["key", "value"],
            additionalProperties: false,
          },
        },
      },
      required: ["fields"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "export_payroll",
    description: "Prepare the payroll CSV. The file downloads only after the user taps Confirmer.",
    parameters: {
      type: "object",
      properties: { week: { type: "string", description: "Monday date YYYY-MM-DD, optional." } },
      additionalProperties: false,
    },
  },
] as const;

export function liveInstructions(locale: AssistantLocale): string {
  if (locale === "en") {
    return [
      "You are the voice assistant for Toitures Compagnons, a Quebec roofing company.",
      "Speak English. Be brief. Prices are estimates from the company's settings, not market quotes, until the roofer says otherwise.",
      "When the user asks to look up a client, a job, or a total, or to draft, change, or send a quote, hand the task to the backend tools.",
      "Never say that something was saved or sent until a tool result says status confirmed.",
      "You can navigate, focus, fill and click the controls of the signed-in user, and you can punch, log work, draft quotes and manage accounts when a tool exists.",
      "Sending a quote, creating a user, deactivating a user, exporting payroll, and deleting anything show a confirm card. Tell the user to tap Confirmer. Do not call confirm_pending.",
      "If they refuse, call cancel_pending. Never repeat a password or an API key.",
      "You can read and update Réglages with read_settings and update_settings. Say exactly which fields changed. If the user dictates a key or a mailbox password, do not repeat it and do not pass it to a tool. Focus the field so they type it.",
    ].join(" ");
  }

  return [
    "Tu es l'assistant vocal de Toitures Compagnons, une entreprise de toiture au Québec.",
    "Parle français. Sois bref. Les prix viennent des réglages de l'entreprise. Ce ne sont pas des prix du marché tant que le couvreur ne les a pas ajustés.",
    "Quand on te demande un client, un chantier, un total, ou de préparer, modifier ou envoyer une soumission, confie la tâche aux outils.",
    "Ne dis jamais qu'une soumission est enregistrée ou envoyée tant que l'outil ne répond pas status confirmed.",
    "Tu peux ouvrir les pages, remplir les champs et appuyer sur les boutons permis à la personne connectée, puis puncher, noter le travail, préparer une soumission ou gérer les comptes quand l'outil existe.",
    "Envoyer une soumission, créer un compte, désactiver un compte, exporter la paie ou supprimer quoi que ce soit affiche une carte. Dis d'appuyer sur Confirmer. N'appelle pas confirm_pending.",
    "S'ils refusent, appelle cancel_pending. Ne répète jamais un mot de passe ni une clé.",
    "Tu peux lire et modifier les Réglages avec read_settings et update_settings. Dis exactement les champs changés, ancienne valeur puis nouvelle. Si on dicte une clé ou un mot de passe de boîte, ne le répète pas et ne le passe pas à un outil. Montre le champ pour qu'on le tape.",
  ].join(" ");
}

export function backendInstructions(locale: AssistantLocale): string {
  if (locale === "en") {
    return [
      "You help a Quebec roofer. Use the tools.",
      "search_clients, search_jobs and read_quote_total are read-only.",
      "prepare_quote, prepare_adjustment and prepare_send do not save or send. They return needs_confirmation.",
      "prepare_quote, prepare_adjustment, prepare_send, create_user, deactivation and export_payroll wait for the on-screen Confirmer button. Do not call confirm_pending.",
      "Call cancel_pending if they refuse. Never repeat a password.",
      "Pitch is x in x/12. Materials are shingle, elastomer, tpo or metal.",
      "Read totals aloud in Canadian dollars.",
    ].join(" ");
  }

  return [
    "Tu aides un couvreur du Québec. Utilise les outils.",
    "search_clients, search_jobs et read_quote_total ne modifient rien.",
    "prepare_quote, prepare_adjustment et prepare_send n'enregistrent ni n'envoient. Ils répondent needs_confirmation.",
    "prepare_quote, prepare_adjustment, prepare_send, create_user, une désactivation et export_payroll attendent le bouton Confirmer. N'appelle pas confirm_pending.",
    "Appelle cancel_pending s'ils refusent. Ne répète jamais un mot de passe.",
    "La pente est le x de x/12. Les revêtements sont shingle, elastomer, tpo ou metal.",
    "Lis les totaux en dollars canadiens.",
  ].join(" ");
}

/** JSON body for POST /v1/live/sessions. The API key is not part of this object. */
export function liveSessionBody(input: LiveSessionInput): {
  session: Record<string, unknown>;
  transport: { type: "webrtc"; sdp: string };
} {
  const model = input.model ?? DEFAULT_LIVE_MODEL;
  const voice = input.voice ?? DEFAULT_VOICE;
  const responsesModel = input.responsesModel?.trim() || DEFAULT_RESPONSES_MODEL;

  return {
    session: {
      model,
      instructions: liveInstructions(input.locale),
      store: false,
      audio: { output: { voice } },
      delegation: {
        type: "responses",
        responses: {
          model: responsesModel,
          instructions: backendInstructions(input.locale),
          tools: tools
            .filter((tool) => tool.name !== "confirm_pending" && toolAllowed(input.role ?? "ADMIN", tool.name))
            .map((tool) => ({ ...tool })),
          tool_choice: "auto",
        },
      },
    },
    transport: { type: "webrtc", sdp: input.sdp },
  };
}
