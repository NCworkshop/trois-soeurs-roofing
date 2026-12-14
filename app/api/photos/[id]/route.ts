import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth";
import { contentTypeFor, storedPhotoPath } from "@/lib/photos";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await sessionUserId();

  if (!userId) {
    return new NextResponse(null, { status: 401 });
  }

  const { id } = await context.params;
  const photo = await prisma.jobPhoto.findUnique({ where: { id } });
  const filePath = photo ? storedPhotoPath(photo.url) : null;

  if (!filePath) {
    return new NextResponse(null, { status: 404 });
  }

  const bytes = await readFile(filePath);

  return new NextResponse(bytes, {
    headers: {
      "Content-Type": contentTypeFor(filePath),
      "Cache-Control": "private, no-store",
    },
  });
}
