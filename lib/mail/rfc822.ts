function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function header(value: string): string {
  const clean = oneLine(value);

  if (/^[\t\x20-\x7e]*$/.test(clean)) return clean;

  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

/** RFC 822 message, base64url-encoded for the Gmail API. */
export function gmailRaw(input: {
  from: string;
  to: string;
  subject: string;
  text: string;
  attachment: { filename: string; content: Buffer; contentType: string } | null;
}): string {
  const lines = [
    `From: ${header(input.from)}`,
    `To: ${header(input.to)}`,
    `Subject: ${header(input.subject)}`,
    "MIME-Version: 1.0",
  ];

  if (!input.attachment) {
    lines.push("Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: 8bit", "", input.text);
  } else {
    const boundary = `tc-${input.attachment.content.length.toString(16)}-${input.subject.length.toString(16)}`;
    lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`, "");
    lines.push(`--${boundary}`, "Content-Type: text/plain; charset=utf-8", "", input.text, "");
    lines.push(
      `--${boundary}`,
      `Content-Type: ${input.attachment.contentType}; name="${input.attachment.filename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${input.attachment.filename}"`,
      "",
      input.attachment.content.toString("base64"),
      "",
      `--${boundary}--`,
    );
  }

  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}
