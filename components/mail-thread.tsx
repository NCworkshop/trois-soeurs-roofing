import { getI18n } from "@/lib/i18n/server";
import { formatDateTime } from "@/lib/format";
import { MailCompose } from "@/components/mail-compose";

export type MailThreadMessage = {
  id: string;
  threadId: string;
  direction: string;
  fromAddress: string;
  toAddress: string;
  subject: string;
  snippet: string;
  sentAt: Date;
};

export async function MailThread({
  messages,
  clientId,
  jobId,
}: {
  messages: MailThreadMessage[];
  clientId: string;
  jobId: string;
}) {
  const { t, locale } = await getI18n();
  const groups = new Map<string, MailThreadMessage[]>();

  for (const message of messages) {
    const key = message.threadId || message.id;
    const group = groups.get(key) ?? [];
    group.push(message);
    groups.set(key, group);
  }

  const threads = [...groups.values()].sort((left, right) => {
    const leftTime = left[left.length - 1]?.sentAt.getTime() ?? 0;
    const rightTime = right[right.length - 1]?.sentAt.getTime() ?? 0;
    return rightTime - leftTime;
  });

  return (
    <section className="mt-10 max-w-3xl">
      <h2 className="text-lg font-semibold">{t("mail.thread")}</h2>
      {threads.length === 0 ? (
        <p className="mt-3 text-ink-soft">{t("mail.empty")}</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {threads.map((thread) => {
            const first = thread[0];

            return (
              <li key={first?.threadId || first?.id} className="rounded-md border border-line bg-card p-4">
                <p className="font-medium">{first?.subject || t("mail.thread")}</p>
                <ul className="mt-3 space-y-3">
                  {thread.map((message) => (
                    <li key={message.id} className="border-t border-line pt-3 first:border-0 first:pt-0">
                      <p className="text-sm text-ink-soft">
                        {message.direction === "out" ? t("mail.outbound") : t("mail.inbound")}
                        {" · "}
                        {formatDateTime(message.sentAt, locale)}
                      </p>
                      <p className="mt-1 text-sm">
                        {t("mail.from")} {message.fromAddress || "—"}
                      </p>
                      <p className="text-sm">
                        {t("mail.to")} {message.toAddress || "—"}
                      </p>
                      {message.snippet ? <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{message.snippet}</p> : null}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      <MailCompose clientId={clientId} jobId={jobId} />
    </section>
  );
}
