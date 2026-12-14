import {
  DEFAULT_LIVE_MODEL,
  DEFAULT_RESPONSES_MODEL,
  DEFAULT_VOICE,
  type AssistantVoice,
  type LiveModel,
} from "./catalog";

export type AssistantLocale = "fr" | "en";

export type LiveSessionInput = {
  model?: LiveModel;
  voice?: AssistantVoice;
  responsesModel?: string;
  locale: AssistantLocale;
  sdp: string;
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
] as const;

export function liveInstructions(locale: AssistantLocale): string {
  if (locale === "en") {
    return [
      "You are the voice assistant for Toitures Compagnons, a Quebec roofing company.",
      "Speak English. Be brief. Prices are estimates from the company's settings, not market quotes, until the roofer says otherwise.",
      "When the user asks to look up a client, a job, or a total, or to draft, change, or send a quote, hand the task to the backend tools.",
      "Never say that something was saved or sent until a tool result says status confirmed.",
      "A prepared action is not done. Ask the user to confirm on screen or to say yes. Only then call confirm_pending.",
      "If they say no, call cancel_pending.",
    ].join(" ");
  }

  return [
    "Tu es l'assistant vocal de Toitures Compagnons, une entreprise de toiture au Québec.",
    "Parle français. Sois bref. Les prix viennent des réglages de l'entreprise. Ce ne sont pas des prix du marché tant que le couvreur ne les a pas ajustés.",
    "Quand on te demande un client, un chantier, un total, ou de préparer, modifier ou envoyer une soumission, confie la tâche aux outils.",
    "Ne dis jamais qu'une soumission est enregistrée ou envoyée tant que l'outil ne répond pas status confirmed.",
    "Une action préparée n'est pas faite. Demande de confirmer à l'écran ou de dire oui. Seulement ensuite, appelle confirm_pending.",
    "S'ils disent non, appelle cancel_pending.",
  ].join(" ");
}

export function backendInstructions(locale: AssistantLocale): string {
  if (locale === "en") {
    return [
      "You help a Quebec roofer. Use the tools.",
      "search_clients, search_jobs and read_quote_total are read-only.",
      "prepare_quote, prepare_adjustment and prepare_send do not save or send. They return needs_confirmation.",
      "Call confirm_pending only after the user has clearly agreed. Call cancel_pending if they refuse.",
      "Pitch is x in x/12. Materials are shingle, elastomer, tpo or metal.",
      "Read totals aloud in Canadian dollars.",
    ].join(" ");
  }

  return [
    "Tu aides un couvreur du Québec. Utilise les outils.",
    "search_clients, search_jobs et read_quote_total ne modifient rien.",
    "prepare_quote, prepare_adjustment et prepare_send n'enregistrent ni n'envoient. Ils répondent needs_confirmation.",
    "Appelle confirm_pending seulement après un oui clair. Appelle cancel_pending s'ils refusent.",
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
          tools: tools.map((tool) => ({ ...tool })),
          tool_choice: "auto",
        },
      },
    },
    transport: { type: "webrtc", sdp: input.sdp },
  };
}
