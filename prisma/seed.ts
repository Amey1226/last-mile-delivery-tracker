import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Demo credentials (also documented in README):
//   admin@delivery.test    / Admin@123
//   aarav@example.com      / Customer@123
//   priya@example.com      / Customer@123
//   ravi.agent@delivery.test / Agent@123   (North zone, AVAILABLE)
//   sana.agent@delivery.test / Agent@123   (South zone, AVAILABLE)
//   vikram.agent@delivery.test / Agent@123 (West zone, OFFLINE)

async function main() {
  // ---------- Zones ----------
  const north = await prisma.zone.upsert({
    where: { code: "NORTH" },
    update: {},
    create: { name: "North Zone", code: "NORTH" },
  });
  const south = await prisma.zone.upsert({
    where: { code: "SOUTH" },
    update: {},
    create: { name: "South Zone", code: "SOUTH" },
  });
  const west = await prisma.zone.upsert({
    where: { code: "WEST" },
    update: {},
    create: { name: "West Zone", code: "WEST" },
  });

  // ---------- Areas (pincode → zone mapping) ----------
  const areas: Array<{ name: string; pincode: string; zoneId: string }> = [
    { name: "Connaught Place", pincode: "110001", zoneId: north.id },
    { name: "Karol Bagh", pincode: "110005", zoneId: north.id },
    { name: "Rohini", pincode: "110085", zoneId: north.id },
    { name: "Koramangala", pincode: "560034", zoneId: south.id },
    { name: "Indiranagar", pincode: "560038", zoneId: south.id },
    { name: "Jayanagar", pincode: "560041", zoneId: south.id },
    { name: "Andheri West", pincode: "400053", zoneId: west.id },
    { name: "Bandra West", pincode: "400050", zoneId: west.id },
  ];
  for (const area of areas) {
    await prisma.area.upsert({
      where: { pincode: area.pincode },
      update: { name: area.name, zoneId: area.zoneId },
      create: area,
    });
  }

  // ---------- Rate cards: {B2B,B2C} × {INTRA,INTER} ----------
  const rateCards = [
    { orderType: "B2C", rateType: "INTRA", perKgRate: "30.00", baseRate: null },
    { orderType: "B2C", rateType: "INTER", perKgRate: "50.00", baseRate: null },
    { orderType: "B2B", rateType: "INTRA", perKgRate: "20.00", baseRate: "100.00" },
    { orderType: "B2B", rateType: "INTER", perKgRate: "35.00", baseRate: "150.00" },
  ] as const;
  for (const card of rateCards) {
    await prisma.rateCard.upsert({
      where: {
        orderType_rateType: { orderType: card.orderType, rateType: card.rateType },
      },
      update: { perKgRate: card.perKgRate, baseRate: card.baseRate },
      create: { ...card },
    });
  }

  // ---------- COD surcharges ----------
  await prisma.codSurcharge.upsert({
    where: { orderType: "B2C" },
    update: { amount: "25.00" },
    create: { orderType: "B2C", amount: "25.00" },
  });
  await prisma.codSurcharge.upsert({
    where: { orderType: "B2B" },
    update: { amount: "40.00" },
    create: { orderType: "B2B", amount: "40.00" },
  });

  // ---------- Users ----------
  const [adminHash, customerHash, agentHash] = await Promise.all([
    bcrypt.hash("Admin@123", 10),
    bcrypt.hash("Customer@123", 10),
    bcrypt.hash("Agent@123", 10),
  ]);

  await prisma.user.upsert({
    where: { email: "admin@delivery.test" },
    update: {},
    create: {
      name: "Admin",
      email: "admin@delivery.test",
      passwordHash: adminHash,
      role: "ADMIN",
      phone: "+919800000001",
    },
  });

  for (const customer of [
    { name: "Aarav Sharma", email: "aarav@example.com", phone: "+919800000002" },
    { name: "Priya Patel", email: "priya@example.com", phone: "+919800000003" },
  ]) {
    await prisma.user.upsert({
      where: { email: customer.email },
      update: {},
      create: { ...customer, passwordHash: customerHash, role: "CUSTOMER" },
    });
  }

  // ---------- Agents (user + agent profile) ----------
  const agentSeeds = [
    {
      name: "Ravi Kumar",
      email: "ravi.agent@delivery.test",
      phone: "+919800000004",
      zoneId: north.id,
      lat: 28.6329,
      lng: 77.2195,
      status: "AVAILABLE",
    },
    {
      name: "Sana Iyer",
      email: "sana.agent@delivery.test",
      phone: "+919800000005",
      zoneId: south.id,
      lat: 12.9352,
      lng: 77.6245,
      status: "AVAILABLE",
    },
    {
      name: "Vikram Joshi",
      email: "vikram.agent@delivery.test",
      phone: "+919800000006",
      zoneId: west.id,
      lat: 19.1197,
      lng: 72.8464,
      status: "OFFLINE",
    },
  ] as const;

  for (const seed of agentSeeds) {
    const user = await prisma.user.upsert({
      where: { email: seed.email },
      update: {},
      create: {
        name: seed.name,
        email: seed.email,
        passwordHash: agentHash,
        role: "AGENT",
        phone: seed.phone,
      },
    });
    await prisma.agent.upsert({
      where: { userId: user.id },
      update: { currentZoneId: seed.zoneId, status: seed.status },
      create: {
        userId: user.id,
        currentZoneId: seed.zoneId,
        lat: seed.lat,
        lng: seed.lng,
        status: seed.status,
      },
    });
  }

  console.log("Seed complete:");
  console.log("  3 zones, 8 areas, 4 rate cards, 2 COD surcharges");
  console.log("  1 admin, 2 customers, 3 agents");
  console.log("  Logins: admin@delivery.test / Admin@123");
  console.log("          aarav@example.com / Customer@123");
  console.log("          ravi.agent@delivery.test / Agent@123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
