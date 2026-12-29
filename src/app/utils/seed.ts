import "dotenv/config";
import { Role, UserStatus } from "../../generated/prisma/enums.js";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";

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

const seedBanners = async () => {
  const existingCount = await prisma.banner.count();

  if (existingCount > 0) {
    console.log(
      `Banners already exist (${existingCount}). Skipping banner seed.`,
    );
    return;
  }

  await prisma.banner.createMany({
    data: [
      {
        type: "HERO_SLIDE",
        theme: "dark",
        badge: "Farm Fresh Daily",
        title: "Farm Fresh",
        subtitle: "Handpicked Every Day",
        image: "/images/shop1.jpg",
        href: "/shop",
        ctaLabel: "Shop Now",
        priceLabel: "Starting from",
        price: null,
        sortOrder: 0,
        isActive: true,
      },
      {
        type: "HERO_SLIDE",
        theme: "light",
        badge: "100% Farm Fresh Food",
        title: "Fresh Organic",
        subtitle: "Food For All",
        image: "/images/6029674.jpg",
        href: "/shop",
        ctaLabel: "Shop Now",
        priceLabel: "Starting from",
        price: null,
        sortOrder: 1,
        isActive: true,
      },
      {
        type: "HERO_SLIDE",
        theme: "light",
        badge: "100% Organic & Fresh",
        title: "Healthy Living",
        subtitle: "Everything You Need",
        image: "/images/contact2.jpg",
        href: "/shop",
        ctaLabel: "Shop Now",
        priceLabel: "Starting from",
        price: null,
        sortOrder: 2,
        isActive: true,
      },
      {
        type: "PROMO_CARD",
        theme: "light",
        description: "100% Organic & Fresh",
        title: "Fresh Farm Vegetables",
        image: "/images/shop1.jpg",
        href: "/shop?category=fresh-vegetables",
        ctaLabel: "Shop Now",
        priceLabel: "From",
        price: null,
        sortOrder: 0,
        isActive: true,
      },
      {
        type: "PROMO_CARD",
        theme: "green",
        title: "Daily Grocery",
        subtitle: "Everything You Need",
        image: "/images/shop.jpg",
        href: "/shop",
        ctaLabel: "Shop Now",
        sortOrder: 1,
        isActive: true,
      },
      {
        type: "PROMO_CARD",
        theme: "pink",
        title: "Seasonal Fruits",
        subtitle: "All Fresh & Organic",
        discountText: "15% OFF",
        image: "/images/contact2.jpg",
        href: "/category/fruits",
        ctaLabel: "Shop Now",
        sortOrder: 2,
        isActive: true,
      },
    ],
  });

  console.log("Default homepage banners seeded.");
};

const runSeed = async () => {
  await seedAdmin();
  await seedBanners();
};

runSeed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
