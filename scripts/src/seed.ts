import { db } from "@workspace/db";
import {
  usersTable,
  productsTable,
  roomsTable,
  postsTable,
  eventsTable,
  companiesTable,
  documentsTable,
  commentsTable,
} from "@workspace/db/schema";
import crypto from "crypto";

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password + "wecowork_salt_2024").digest("hex");
}

async function seed() {
  console.log("Seeding database...");

  // Users
  const existingUsers = await db.select().from(usersTable).limit(1);
  if (existingUsers.length > 0) {
    console.log("Database already seeded, skipping...");
    return;
  }

  const [admin] = await db.insert(usersTable).values({
    name: "Admin Wecowork",
    email: "admin@wecowork.dk",
    passwordHash: hashPassword("admin123"),
    phone: "+45 12 34 56 78",
    company: "Wecowork",
    role: "admin",
    backendId: "WC-ADMIN001",
  }).returning();

  const [user1] = await db.insert(usersTable).values({
    name: "Sofie Andersen",
    email: "sofie@example.com",
    passwordHash: hashPassword("test123"),
    phone: "+45 87 65 43 21",
    company: "Kreativ Studio",
    role: "user",
    backendId: "WC-USR001",
  }).returning();

  const [user2] = await db.insert(usersTable).values({
    name: "Lars Nielsen",
    email: "lars@example.com",
    passwordHash: hashPassword("test123"),
    phone: "+45 22 33 44 55",
    company: "TechStart ApS",
    role: "user",
    backendId: "WC-USR002",
  }).returning();

  console.log("Users created:", admin.id, user1.id, user2.id);

  // Products
  await db.insert(productsTable).values([
    { name: "Kaffe", description: "Friskbrygget kaffe", price: "15.00", category: "Drikkevarer", stock: 50, isAvailable: true },
    { name: "Latte", description: "Cremet latte med sødmælk", price: "35.00", category: "Drikkevarer", stock: 30, isAvailable: true },
    { name: "Americano", description: "Dobbelt espresso med vand", price: "25.00", category: "Drikkevarer", stock: 40, isAvailable: true },
    { name: "Vand (flaske)", description: "Dansk kildevand 50cl", price: "20.00", category: "Drikkevarer", stock: 100, isAvailable: true },
    { name: "Energy Drink", description: "Red Bull 250ml", price: "25.00", category: "Drikkevarer", stock: 20, isAvailable: true },
    { name: "Croissant", description: "Smørcroissant fra det lokale bageri", price: "30.00", category: "Mad", stock: 15, isAvailable: true },
    { name: "Rugbrødsmad", description: "Rugbrød med ost og tomat", price: "45.00", category: "Mad", stock: 10, isAvailable: true },
    { name: "Frugt", description: "Sæsonens friske frugt", price: "20.00", category: "Mad", stock: 25, isAvailable: true },
    { name: "Proteinbar", description: "Chokolade proteinbar", price: "35.00", category: "Snacks", stock: 30, isAvailable: true },
    { name: "Chips", description: "Saltede chips", price: "15.00", category: "Snacks", stock: 20, isAvailable: true },
  ]);
  console.log("Products created");

  // Rooms
  await db.insert(roomsTable).values([
    {
      name: "Mødelokale A",
      description: "Lyst mødelokale med havudsigt. Ideel til teammøder og præsentationer.",
      type: "meeting",
      capacity: 8,
      hourlyRate: null,
      amenities: ["Projektor", "Whiteboard", "Videokonference", "Kaffe"],
      isAvailable: true,
    },
    {
      name: "Mødelokale B",
      description: "Intimt mødelokale til mindre teams og 1:1-møder.",
      type: "meeting",
      capacity: 4,
      hourlyRate: null,
      amenities: ["TV-skærm", "Whiteboard", "Kaffe"],
      isAvailable: true,
    },
    {
      name: "Konferencelokale",
      description: "Stort konferencelokale til workshops og større arrangementer.",
      type: "meeting",
      capacity: 20,
      hourlyRate: null,
      amenities: ["Projektor", "Lydanlæg", "Videokonference", "Catering"],
      isAvailable: true,
    },
    {
      name: "Podcastrum",
      description: "Professionelt podcaststudie med alt udstyr til optagelse og streaming.",
      type: "podcast",
      capacity: 4,
      hourlyRate: "350.00",
      amenities: ["Mikrofoner", "Headsets", "Mixer", "Kamera", "Lys", "Lydtæt"],
      isAvailable: true,
    },
  ]);
  console.log("Rooms created");

  // Posts
  const [post1] = await db.insert(postsTable).values({
    userId: admin.id,
    title: "Velkommen til Wecowork!",
    content: "Vi er super glade for at alle er kommet godt i gang med den nye app. Her kan du holde dig opdateret med nyheder, booke lokaler og købe fra vores trustbar. Har du spørgsmål, er du altid velkommen til at skrive til os.",
    isPinned: true,
    isImportant: true,
  }).returning();

  const [post2] = await db.insert(postsTable).values({
    userId: admin.id,
    title: "Ny kaffemaskine er ankommet!",
    content: "Vi har fået en helt ny, state-of-the-art kaffemaskine. Den brygger barista-kvalitet kaffe på under 30 sekunder. Prøv den og giv os din feedback!",
    isPinned: false,
    isImportant: false,
  }).returning();

  const [post3] = await db.insert(postsTable).values({
    userId: user1.id,
    title: "Søger samarbejdspartner til UX-projekt",
    content: "Hej alle! Jeg er i gang med et spændende UX-projekt for en startup og søger en dygtig frontend-udvikler til samarbejde. Projektet forventes at løbe 2-3 måneder. Er der nogen der er interesserede?",
    isPinned: false,
    isImportant: false,
  }).returning();

  await db.insert(commentsTable).values([
    { postId: post1.id, userId: user1.id, content: "Tak for en super app! Bruger den allerede til at booke mødelokaler 🙌" },
    { postId: post2.id, userId: user2.id, content: "Har prøvet kaffen - den er fantastisk! En stor forbedring." },
    { postId: post3.id, userId: user2.id, content: "Det lyder interessant! Jeg er Vue/React-udvikler. Lad os tage en snak." },
    { postId: post3.id, userId: admin.id, content: "Fedt initiativ! I kan bruge mødelokale A til et opstartsmøde hvis I vil." },
  ]);
  console.log("Posts and comments created");

  // Events
  await db.insert(eventsTable).values([
    {
      title: "Netværksmøde: Startup Edition",
      description: "Månedligt netværksmøde med fokus på startups og iværksætteri. Mød dine medlejere og udvid dit netværk over et glas vin.",
      date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      location: "Konferencelokalet",
    },
    {
      title: "Workshop: AI i din forretning",
      description: "Lær hvordan du kan bruge AI-værktøjer til at automatisere arbejdsgange og effektivisere din forretning. Eksperter fra branchen deler deres erfaringer.",
      date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      location: "Mødelokale A",
    },
    {
      title: "Sommer Rooftop Grill",
      description: "Uformel sommerfest på taget! Bring en ret og nyd aftensmålet med god musik og endnu bedre selskab. RSVP så vi kan sørge for nok grill-mad.",
      date: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      location: "Rooftop",
    },
  ]);
  console.log("Events created");

  // Companies
  await db.insert(companiesTable).values([
    {
      name: "Kreativ Studio",
      description: "Vi er et kreativt bureau specialiseret i branding, webdesign og digital markedsføring.",
      industry: "Design & Marketing",
      website: "https://kreativstudio.dk",
      memberCount: 3,
    },
    {
      name: "TechStart ApS",
      description: "Software startup der bygger næste generations project management tools.",
      industry: "Software",
      website: "https://techstart.dk",
      memberCount: 5,
    },
    {
      name: "Green Consulting",
      description: "Bæredygtighedsrådgivning til virksomheder der ønsker at reducere deres CO2-aftryk.",
      industry: "Bæredygtighed",
      website: "https://greenconsulting.dk",
      memberCount: 2,
    },
    {
      name: "Foto & Video",
      description: "Professionel fotografi og videooproduktion til virksomheder og events.",
      industry: "Medier",
      website: "https://fotovideo.dk",
      memberCount: 2,
    },
    {
      name: "Nordic Law",
      description: "Advokatfirma specialiseret i iværksætteri, startup-jura og IP-ret.",
      industry: "Jura",
      website: "https://nordiclaw.dk",
      memberCount: 4,
    },
  ]);
  console.log("Companies created");

  // Documents
  await db.insert(documentsTable).values([
    {
      title: "WiFi-koder",
      content: `# WiFi-koder

## Gæstenetværk
Netværk: **Wecowork-Guest**
Adgangskode: **welcome2024**

## Arbejdsnetværk
Netværk: **Wecowork-Pro**
Adgangskode: **kontorfaellesskab**
_(Kun for aktive lejere)_

## 5GHz netværk (hurtigst)
Netværk: **Wecowork-Pro-5G**
Adgangskode: **kontorfaellesskab**`,
      category: "Praktisk",
    },
    {
      title: "Husregler",
      content: `# Husregler

## Generelt
- Respekter dine medlejere og hold støjniveauet nede
- Telefon- og videomøder bedes holdes i mødelokalerne
- Ryd op efter dig selv i køkkenet og fællesarealerne
- Besøgende er velkomne, men giv besked i appen

## Mødelokaler
- Book lokalet i appen FØR brug
- Mød til tiden og frigiv lokalet når du er færdig
- Ryd op efter mødet (whiteboard, kaffekrus, etc.)

## Køkken & Trustbar
- Sæt dit navn på din mad i køleskabet
- Køb via appen - alt er registreret
- Opvask ryddes selv

## Sikkerhed
- Luk altid døren efter dig
- Giv ALDRIG din adgangskode til andre
- Kontakt os ved tab af nøglekort`,
      category: "Regler",
    },
    {
      title: "Kontaktoplysninger",
      content: `# Kontaktoplysninger

## Administration
**Sarah Jensen** (Manager)
Email: sarah@wecowork.dk
Telefon: +45 12 34 56 78
_Tilgængelig: Man-Fre 9-17_

## Teknisk support
Email: support@wecowork.dk
_Svar inden for 24 timer_

## Akut (udenfor åbningstid)
Telefon: +45 98 76 54 32

## Adresse
Wecowork
Nørrebrogade 100, 3. sal
2200 København N`,
      category: "Kontakt",
    },
    {
      title: "Åbningstider",
      content: `# Åbningstider

## Reception
Mandag - Fredag: 08:00 - 18:00
Lørdag: 10:00 - 15:00
Søndag: Lukket

## 24/7 Adgang
Aktive lejere har adgang til bygningen 24/7 via nøglekort.

## Parkering
Parkering i gården er gratis for lejere.
Gæster kan parkere på Nørrebrogade (P-zone).

## Cykelkælder
Tilgængelig alle dage via bagindgangen.`,
      category: "Praktisk",
    },
  ]);
  console.log("Documents created");

  console.log("✅ Database seeded successfully!");
  console.log("\nLogin credentials:");
  console.log("Admin: admin@wecowork.dk / admin123");
  console.log("User: sofie@example.com / test123");
  console.log("User: lars@example.com / test123");
}

seed().catch(console.error).finally(() => process.exit(0));
