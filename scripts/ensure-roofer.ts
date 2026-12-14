import { prisma } from "../lib/prisma";
import { syncRooferAccount } from "../lib/roofer-account";

async function main() {
  const required = process.env.NODE_ENV === "production";
  const result = await syncRooferAccount({ required });

  if (!result.ok) {
    console.log("ROOFER_PASSWORD est absent : compte couvreur non créé.");
    return;
  }

  if (result.created) {
    console.log(`Compte couvreur créé (${result.username}).`);
  } else if (result.rotated) {
    console.log(`Mot de passe du compte couvreur mis à jour (${result.username}).`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
