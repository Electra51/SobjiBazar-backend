import "dotenv/config";
import { Role, UserStatus } from "../../generated/prisma/enums";
import { auth } from "../lib/auth";
import { prisma } from "../lib/prisma";

const ADMIN_NAME = process.env.ADMIN_NAME ?? "Sobji Bazar Admin";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@sobjibazar.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Admin@12345";

const seedAdmin = async () => {
  const existingUser = await prisma.user.findUnique({
    where: { email: ADMIN_EMAIL },
  });

  // Idempotent: if the admin already exists, just make sure the account is
  // an active, verified ADMIN. The password is never overwritten here.
  if (existingUser) {
    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        isDeleted: false,
        deletedAt: null,
      },
    });

    console.log(`Admin already exists: ${ADMIN_EMAIL}`);
    console.log("Role/status ensured. Password was left unchanged.");
    return;
  }

  // Use Better Auth's sign-up API so the password is hashed the same way as
  // every other credential account.
  const result = await auth.api.signUpEmail({
    body: {
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    },
  });

  if (!result?.user?.id) {
    throw new Error("Admin user creation failed");
  }

  await prisma.user.update({
    where: { id: result.user.id },
    data: {
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  console.log(`Admin created: ${ADMIN_EMAIL}`);
  console.log("Change the default admin password after first login.");
};

seedAdmin()
  .catch((error) => {
    console.error("Admin seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
