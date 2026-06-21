import bcrypt from "bcrypt";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "@prisma/client";
import "dotenv/config";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const adminHash = await bcrypt.hash("Admin@123", 12);
  await prisma.user.upsert({
    where: { email: "admin@purplepatchfarms.com" },
    update: {},
    create: {
      email: "admin@purplepatchfarms.com",
      passwordHash: adminHash,
      role: UserRole.SUPER_ADMIN,
      companyName: "Purple Patch Farms",
      isActive: true,
    },
  });

  const buyerHash = await bcrypt.hash("Buyer@123", 12);
  await prisma.user.upsert({
    where: { email: "buyer@test.com" },
    update: { isActive: true },
    create: {
      email: "buyer@test.com",
      passwordHash: buyerHash,
      role: UserRole.B2B_BUYER,
      companyName: "Test Buyer Co",
      isActive: true,
    },
  });

  const sellerUser = await prisma.user.upsert({
    where: { email: "seller@farmco.com" },
    update: {},
    create: {
      email: "seller@farmco.com",
      passwordHash: await bcrypt.hash("Seller@123", 12),
      role: UserRole.SELLER,
      companyName: "Farm Co.",
      isActive: true,
      sellerProfile: {
        create: {
          businessName: "Farm Co. Fresh Produce",
          isVerified: true,
          isActive: true,
        },
      },
    },
    include: { sellerProfile: true },
  });

  if (sellerUser.sellerProfile) {
    const sellerId = sellerUser.sellerProfile.id;
    await prisma.product.upsert({
      where: { sku: "TOM-001" },
      update: {},
      create: { sellerId, name: "Tomatoes", priceInPaise: 4000, unit: "kg", sku: "TOM-001", stock: 500, isActive: true },
    });
    await prisma.product.upsert({
      where: { sku: "POT-001" },
      update: {},
      create: { sellerId, name: "Potatoes", priceInPaise: 2500, unit: "kg", sku: "POT-001", stock: 1000, isActive: true },
    });
    await prisma.product.upsert({
      where: { sku: "ONI-001" },
      update: {},
      create: { sellerId, name: "Onions", priceInPaise: 3000, unit: "kg", sku: "ONI-001", stock: 800, isActive: true },
    });
  }

  await prisma.market.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      name: "APMC Market Hyderabad",
      address: "Bowenpally, Secunderabad",
      city: "Hyderabad",
      isActive: true,
    },
  });

  const driverUser = await prisma.user.upsert({
    where: { email: "driver@ppf.com" },
    update: {},
    create: {
      email: "driver@ppf.com",
      passwordHash: await bcrypt.hash("Driver@123", 12),
      role: UserRole.DRIVER,
      companyName: "PPF Logistics",
      phone: "+919999999999",
      isActive: true,
    },
  });

  await prisma.driver.upsert({
    where: { userId: driverUser.id },
    update: { isAvailable: true },
    create: {
      userId: driverUser.id,
      licenseNumber: "DL-TEST-001",
      vehicleNumber: "TS09AB1234",
      isAvailable: true,
    },
  });

  console.log("Seed complete: admin@purplepatchfarms.com / Admin@123");
  console.log("Test buyer: buyer@test.com / Buyer@123");
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
