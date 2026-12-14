"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/access";
import type { MessageKey } from "@/lib/i18n";
import { saveUploadedPhoto, MAX_PHOTOS } from "@/lib/photos";
import { prisma } from "@/lib/prisma";
import { normalizePostalCode, validEmail, validPhone } from "@/lib/postal";

export type FormState = { error: MessageKey } | null;

const jobTypes = ["ROOF_REPAIR", "REPLACEMENT", "INSPECTION"] as const;
const priorities = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

type JobTypeValue = (typeof jobTypes)[number];
type PriorityValue = (typeof priorities)[number];

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function isJobType(value: string): value is JobTypeValue {
  return jobTypes.includes(value as JobTypeValue);
}

function isPriority(value: string): value is PriorityValue {
  return priorities.includes(value as PriorityValue);
}

async function readPhotos(formData: FormData): Promise<{ error: MessageKey } | { urls: string[] }> {
  const files = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (files.length > MAX_PHOTOS) {
    return { error: "validation.photoCount" };
  }

  const urls: string[] = [];

  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());

    try {
      urls.push(await saveUploadedPhoto(bytes));
    } catch (error) {
      const code = error instanceof Error ? error.message : "";

      if (code === "photoSize") return { error: "validation.photoSize" };
      return { error: "validation.photoType" };
    }
  }

  return { urls };
}

export async function createJobAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const type = text(formData, "type");
  const priority = text(formData, "priority");
  const description = text(formData, "description");

  if (!isJobType(type)) return { error: "validation.type" };
  if (!isPriority(priority)) return { error: "validation.priority" };
  if (!description) return { error: "validation.description" };

  const clientMode = text(formData, "clientMode");
  const draft = await resolveClient(formData, clientMode);

  if ("error" in draft) return draft;

  const photos = await readPhotos(formData);

  if ("error" in photos) return photos;

  const job = await prisma.job.create({
    data: {
      type,
      priority,
      description,
      status: "DRAFT",
      clientId: draft.clientId,
      addressId: draft.addressId,
      photos: {
        create: photos.urls.map((url) => ({ url })),
      },
    },
  });

  redirect(`/chantiers/${job.id}`);
}

async function resolveClient(
  formData: FormData,
  clientMode: string,
): Promise<{ error: MessageKey } | { clientId: string; addressId: string }> {
  if (clientMode === "new") {
    const name = text(formData, "name");
    const email = text(formData, "email").toLowerCase();
    const phone = text(formData, "phone");
    const street = text(formData, "street");
    const city = text(formData, "city");
    const postalCode = normalizePostalCode(text(formData, "postalCode"));

    if (!name) return { error: "validation.name" };
    if (!validEmail(email)) return { error: "validation.email" };
    if (!validPhone(phone)) return { error: "validation.phone" };
    if (!street) return { error: "validation.street" };
    if (!city) return { error: "validation.city" };
    if (!postalCode) return { error: "validation.postal" };

    const client = await prisma.client.create({
      data: {
        name,
        email,
        phone,
        addresses: {
          create: { street, city, postalCode },
        },
      },
      include: { addresses: true },
    });

    const addressId = client.addresses[0]?.id ?? "";

    if (!addressId) return { error: "validation.address" };

    return { clientId: client.id, addressId };
  }

  const clientId = text(formData, "clientId");
  const client = await prisma.client.findUnique({ where: { id: clientId } });

  if (!client) return { error: "validation.client" };

  if (text(formData, "addressMode") === "new") {
    const street = text(formData, "street");
    const city = text(formData, "city");
    const postalCode = normalizePostalCode(text(formData, "postalCode"));

    if (!street) return { error: "validation.street" };
    if (!city) return { error: "validation.city" };
    if (!postalCode) return { error: "validation.postal" };

    const address = await prisma.address.create({
      data: { street, city, postalCode, clientId },
    });
    return { clientId, addressId: address.id };
  }

  const addressId = text(formData, "addressId");
  const address = await prisma.address.findUnique({ where: { id: addressId } });

  if (!address || address.clientId !== clientId) return { error: "validation.address" };

  return { clientId, addressId };
}
