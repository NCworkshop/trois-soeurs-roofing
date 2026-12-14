import {
  JobPriority,
  JobStatus,
  JobType,
  type JobPriority as JobPriorityValue,
  type JobStatus as JobStatusValue,
  type JobType as JobTypeValue,
} from "../lib/generated/prisma/client";
import { defaultPricing } from "../lib/estimate/pricing";
import { prisma } from "../lib/prisma";
import { syncRooferAccount } from "../lib/roofer-account";

type SeedSubmission = {
  sentAt: Date;
  emailTo: string;
  pdfUrl: string | null;
};

type SeedClient = {
  name: string;
  email: string;
  phone: string;
  address: {
    street: string;
    city: string;
    postalCode: string;
    latitude: number | null;
    longitude: number | null;
  };
  job: {
    type: JobTypeValue;
    status: JobStatusValue;
    priority: JobPriorityValue;
    description: string;
    photos: { url: string }[];
    submission: SeedSubmission | null;
  };
};

const clients: SeedClient[] = [
  {
    name: "Marie-Ève Gagnon",
    email: "marie-eve.gagnon@example.com",
    phone: "514 555-0148",
    address: {
      street: "1842, avenue du Mont-Royal Est",
      city: "Montréal",
      postalCode: "H2H 1J6",
      latitude: 45.5276,
      longitude: -73.5802,
    },
    job: {
      type: JobType.ROOF_REPAIR,
      status: JobStatus.SUBMITTED,
      priority: JobPriority.HIGH,
      description:
        "Infiltration au versant sud. Plusieurs bardeaux d'asphalte sont soulevés près de la cheminée, et le solin est à reprendre avant les prochaines pluies.",
      photos: [
        { url: "https://example.com/chantiers/gagnon/versant-sud.jpg" },
        { url: "https://example.com/chantiers/gagnon/solin-cheminee.jpg" },
      ],
      submission: null,
    },
  },
  {
    name: "Jean-Philippe Roy",
    email: "jean-philippe.roy@example.com",
    phone: "418 555-0172",
    address: {
      street: "48, rue Saint-Louis",
      city: "Québec",
      postalCode: "G1R 3Z2",
      latitude: 46.8123,
      longitude: -71.2065,
    },
    job: {
      type: JobType.REPLACEMENT,
      status: JobStatus.SENT,
      priority: JobPriority.NORMAL,
      description:
        "Toit plat du triplex. La membrane élastomère est en fin de vie : les joints sont ouverts et l'eau s'accumule autour du drain.",
      photos: [{ url: "https://example.com/chantiers/roy/membrane-drain.jpg" }],
      submission: {
        sentAt: new Date("2026-11-12T19:30:00.000Z"),
        emailTo: "jean-philippe.roy@example.com",
        pdfUrl: "https://example.com/soumissions/roy-membrane-elastomere.pdf",
      },
    },
  },
  {
    name: "Nadine Béliveau",
    email: "nadine.beliveau@example.com",
    phone: "819 555-0164",
    address: {
      street: "1220, rue King Ouest",
      city: "Sherbrooke",
      postalCode: "J1H 1S1",
      latitude: null,
      longitude: null,
    },
    job: {
      type: JobType.INSPECTION,
      status: JobStatus.DRAFT,
      priority: JobPriority.LOW,
      description:
        "Inspection préventive d'une toiture de bardeaux d'asphalte d'environ dix-huit ans. Pas de travaux immédiats : un avis avant l'hiver suffit.",
      photos: [],
      submission: null,
    },
  },
];

async function main() {
  await prisma.$transaction(async (tx) => {
    await tx.submission.deleteMany();
    await tx.jobPhoto.deleteMany();
    await tx.job.deleteMany();
    await tx.address.deleteMany();
    await tx.client.deleteMany();

    for (const entry of clients) {
      const client = await tx.client.create({
        data: {
          name: entry.name,
          email: entry.email,
          phone: entry.phone,
        },
      });

      const address = await tx.address.create({
        data: {
          ...entry.address,
          clientId: client.id,
        },
      });

      const job = await tx.job.create({
        data: {
          type: entry.job.type,
          status: entry.job.status,
          priority: entry.job.priority,
          description: entry.job.description,
          clientId: client.id,
          addressId: address.id,
          photos: { create: entry.job.photos },
        },
      });

      if (entry.job.submission) {
        await tx.submission.create({
          data: {
            jobId: job.id,
            ...entry.job.submission,
          },
        });
      }
    }
  });

  const jobs = await prisma.job.findMany({ include: { address: true } });

  for (const job of jobs) {
    if (job.address.clientId !== job.clientId) {
      throw new Error(`Le chantier ${job.id} ne pointe pas une adresse du même client.`);
    }
  }

  const [clientCount, jobCount, photoCount, submissionCount] = await Promise.all([
    prisma.client.count(),
    prisma.job.count(),
    prisma.jobPhoto.count(),
    prisma.submission.count(),
  ]);

  const pricingJson = JSON.stringify(defaultPricing);
  const settings = await prisma.companySettings.findUnique({ where: { id: "default" } });

  if (!settings) {
    await prisma.companySettings.create({
      data: { id: "default", name: "Toitures Compagnons", pricingJson },
    });
  } else if (!settings.pricingJson.trim()) {
    await prisma.companySettings.update({
      where: { id: "default" },
      data: { pricingJson },
    });
  }

  const account = await syncRooferAccount({ required: process.env.NODE_ENV === "production" });

  if (account.ok && account.created) {
    console.log(`Compte couvreur créé (${account.username}).`);
  } else if (account.ok && account.rotated) {
    console.log(`Mot de passe du compte couvreur mis à jour (${account.username}).`);
  }

  const soumissions = submissionCount > 1 ? "soumissions" : "soumission";

  console.log(
    `Jeu de données chargé : ${clientCount} clients, ${jobCount} chantiers, ${photoCount} photos, ${submissionCount} ${soumissions}.`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
