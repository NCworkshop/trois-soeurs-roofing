import { prisma } from "../lib/prisma";
import { syncRooferAccount } from "../lib/roofer-account";

async function main() {
  const result = await syncRooferAccount({ required: true });

  if (!result.ok) {
    console.error("ROOFER_PASSWORD est requis.");
    process.exitCode = 1;
    return;
  }

  if (result.created) {
    console.log(`Compte couvreur créé (${result.username}).`);
    return;
  }

  if (result.rotated) {
    console.log(`Mot de passe du compte couvreur mis à jour (${result.username}).`);
    return;
  }

  console.log(`Compte couvreur déjà à jour (${result.username}).`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
