# CoreCraft Home Services: Database Design

**Database:** MongoDB, database name `corecraft`. Accessed through Mongoose (Node.js), so every collection below is defined by a schema in `server/src/models/`.
**Used by:** the Admin Panel (built) and the mobile apps (to be built).

> The mobile app should talk to an API server, not directly to MongoDB. The business rules in section 5 are enforced in the API. If the app writes to the database directly, it will bypass them.

---

## Multiple companies (read this first)

One database serves many companies, and no company may see another's data.

- `companies`: name (unique), email, phone, address, logoUrl, primaryColor, accentColor, isActive.
- **Every collection below has a `company` field** (ObjectId → companies), except `companies` and `counters`.
- `admins.company` is set for everyone except the single `super_admin`, who can see all companies.
- Roles: `super_admin` (only one), `company_admin`, `operations`, `finance`, `support`.
- "Unique" values (customer phone, professional phone, category name, city, page key, settings key, booking/enquiry/payment/ticket codes) are unique **within a company**, not across the database.
- `counters._id` is `"<companyId>:BK"` (also EN, PAY, TK), so each company has its own numbering.
- A reference (customer, service, professional...) must point to a record of the same company.

**Mobile app / new API code:** always filter by the company of the signed-in user, taken from the server side, never from the request. In this project use `runAs(companyId, ...)` from `server/src/lib/tenant.js`; models refuse to run without a company context.

**Upgrading an existing database:** back it up (`node src/export-json.js`), then run `npm run migrate` once.

## Uploaded files

- Collection `uploads`: company, name, mime, size, data (binary), purpose (document | attachment | image | logo), visibility (public | private), uploadedBy.
- Upload: `POST /api/files?purpose=document` with the raw file as the body, headers `Content-Type` and `X-File-Name`. JPG, PNG, WebP or PDF, maximum 5 MB. The answer is `{ url }`, which is what gets stored in fields such as `professionals.documents.fileUrl`, `bookings.media` or `banners.imageUrl`.
- Read: `GET /api/files/:id`. Images and logos are public; documents and attachments need a login token from the same company.
- Professional `docType`: aadhaar, pan, voter_id, driving_licence, passport, id_proof, address_proof, skill_certificate, photo, other.

## 1. Overview

```mermaid
erDiagram
  Category ||--o{ SubCategory : has
  Category ||--o{ Service : has
  SubCategory ||--o{ Service : groups
  Service ||--o{ Price : "priced by"
  Customer ||--o{ Booking : places
  Professional ||--o{ Booking : "assigned to"
  Service ||--o{ Booking : "booked for"
  Customer ||--o{ Enquiry : raises
  Service ||--o{ Enquiry : "asked for"
  Professional ||--o{ Enquiry : "quotes on (embedded)"
  Booking ||--o{ Payment : "paid by"
  Professional ||--o{ Payment : earns
  Professional ||--o{ Payout : receives
  Customer ||--o{ Complaint : raises
  Booking ||--o{ Complaint : "about"
  Booking ||--o{ Review : "reviewed in"
  Professional ||--o{ Review : receives
  Admin ||--o{ Complaint : "assigned to"
  Admin ||--o{ AuditLog : writes
  Professional }o--o{ Category : "skills"
```

Collections (Mongoose model → MongoDB collection name):

| Group | Model → collection |
|---|---|
| People | `Customer` → `customers`, `Professional` → `professionals`, `Admin` → `admins` |
| Catalog | `Category` → `categories`, `SubCategory` → `subcategories`, `Service` → `services`, `ServiceArea` → `serviceareas`, `Price` → `prices` |
| Operations | `Booking` → `bookings`, `Enquiry` → `enquiries`, `Payment` → `payments`, `Payout` → `payouts`, `Complaint` → `complaints`, `Review` → `reviews` |
| Communication / content | `Template` → `templates`, `Broadcast` → `broadcasts`, `Banner` → `banners`, `Faq` → `faqs`, `ContentPage` → `contentpages` |
| System | `Setting` → `settings`, `Counter` → `counters`, `AuditLog` → `auditlogs` |

Conventions: every document has `_id` (ObjectId) plus `createdAt` and `updatedAt` (set automatically), unless noted. "→" means a reference to another collection's `_id`. Money values are plain numbers in rupees (₹). Dates are stored in UTC.

---

## 2. People

### customers
| Field | Type | Notes |
|---|---|---|
| name | String | required |
| phone | String | required, **unique**. The natural login ID |
| email | String | lowercase, optional |
| addresses[] | embedded | `{ _id, label ("Home"/"Work"/"Other"), line1 (required), area, city, pincode, isDefault }` |
| status | `active` \| `blocked` | default `active` |
| blockReason, blockedAt, blockedBy → Admin | | set when blocked |

Indexes: `phone` unique; text index on `name`, `email`.
**Not stored yet:** OTP or password, device or push token. The app developer must add the fields they need (see section 6).

### professionals
| Field | Type | Notes |
|---|---|---|
| name | String | required |
| phone | String | required, **unique** |
| email, city, address, bio | String | `city` should match a `serviceareas.city` |
| experienceYears | Number | default 0 |
| skills[] | → Category | which categories they can work in |
| documents[] | embedded | see below |
| status | `pending` \| `active` \| `rejected` \| `suspended` | default `pending`. Only `active` can receive jobs |
| statusReason | String | why rejected or suspended |
| isAvailable | Boolean | the professional's on/off switch, default true |
| workingDays[] | String | e.g. `["Mon","Tue",...]` |
| workingFrom, workingTo | String `HH:mm` | default 09:00 and 18:00 |
| rating | `{ avg, count }` | computed from visible reviews, never set by the app |

**documents[]**: `{ _id, docType (id_proof | address_proof | skill_certificate | photo | other), number, fileUrl, status (pending | approved | rejected), rejectReason, reviewedAt, reviewedBy }`

Indexes: `phone` unique.

### admins
`name`, `email` (unique), `phone`, `password` (bcrypt hash, never returned by queries), `role` (`super_admin` | `operations` | `finance` | `support`), `isActive`, `lastLoginAt`. Used only by the admin panel.

---

## 3. Catalog and pricing

### categories
`name` (unique), `icon` (emoji), `image` (URL), `description`, `order` (display order), `isActive`.

### subcategories
`category` → Category (required), `name` (required), `icon`, `image`, `order`, `isActive`.

### services
| Field | Notes |
|---|---|
| category → Category | required |
| subCategory → SubCategory | optional; must belong to the same category |
| name, description, icon, image | |
| **bookingType** | `direct` = customer books at a fixed price. `enquiry` = customer posts a requirement and professionals send quotes |
| isActive | only active services should be shown in the app |

### serviceareas
`city` (unique, required), `state` (default "Tamil Nadu"), `zones[]` = `{ _id, name, pincodes[] }`, `isActive`. Defines where the business operates.

### prices
| Field | Notes |
|---|---|
| service → Service | required |
| city | `""` means all cities |
| zone | `""` means the whole city |
| basePrice | required |
| visitCharge | inspection or visit fee |
| taxPercent | optional; if empty, use the default tax from settings |
| isActive | |

Unique index on `(service, city, zone)`.
**Price lookup:** use the most specific active row: city+zone first, then city only, then the global row (`city: ""`). If none exists, `basePrice` is 0, with the default visit charge and tax from `settings.pricing`.

---

## 4. Operations

### bookings (direct services)
| Field | Notes |
|---|---|
| code | `BK-00001`, unique, generated from `counters` |
| customer → Customer, service → Service | required |
| professional → Professional | empty until assigned |
| addressText, city, zone | snapshot of the service address at booking time |
| scheduledAt | Date, required |
| status | `pending` → `assigned` → `in_progress` → `completed`; or `cancelled` |
| timeline[] | `{ status, note, byName, at }`, append-only history (also `rescheduled`) |
| customerNote, adminNote | |
| media[] | URLs of customer photos or videos |
| basePrice, visitCharge, taxAmount, **total** | `total = basePrice + visitCharge + taxAmount`, a snapshot, so later price changes don't alter old bookings |
| paymentStatus | `unpaid` \| `paid` \| `refunded` (kept in step with payments) |
| cancelReason | required when cancelling |

Unique: `code`.

### enquiries (project-type services)
| Field | Notes |
|---|---|
| code | `EN-00001`, unique |
| customer, service | required |
| title (required), description, city, media[] | |
| status | `open` → `quoted` → `accepted`, or `closed` |
| quotes[] | `{ _id, professional → Professional, amount, message, etaDays, customerStatus (pending/approved/rejected), flagged, flagReason, createdAt }` |
| adminNote, closeReason | |

Rules: one quote per professional per enquiry. Approving a quote sets enquiry status to `accepted`. "No response" means `status = open` and `quotes` is empty.

### payments
| Field | Notes |
|---|---|
| code | `PAY-00001`, unique |
| booking, customer, professional | references (booking is optional for manual entries) |
| amount | required |
| commissionAmount | platform's cut = `amount × commissionPercent / 100` at the time of payment |
| gateway | `razorpay` \| `upi` \| `card` \| `cash` |
| gatewayRef | the gateway's transaction ID |
| status | `pending` \| `success` \| `failed` \| `refunded` \| `partially_refunded` |
| failureReason | required when `failed` |
| refundAmount, refundReason, refundedAt | refunds are cumulative: `refundAmount ≤ amount` |
| paidAt | set when status becomes `success` |

### payouts
Money paid out to a professional: `professional` (required), `amount`, `method` (`bank` | `upi` | `cash`), `reference`, `note`, `paidAt`.
**Earnings ledger (computed, not stored):** `net = Σ(amount − refundAmount − commissionAmount)` over the professional's paid payments. `due = net − Σ payouts`.

### complaints
`code` (`TK-00001`), `customer` (required), `booking`, `professional`, `subject` (required), `description`, `category` (`service_quality` | `payment` | `behaviour` | `delay` | `other`), `priority` (`low` | `medium` | `high`), `status` (`open` | `in_progress` | `resolved` | `closed`), `assignedTo` → Admin, `resolution`, `notes[]` = `{ text, internal, byName, at }`.
Notes with `internal: false` are updates the customer may see. `internal: true` is admin-only and **must never be returned to the app**.

### reviews
`booking`, `customer` (required), `professional` (required), `rating` (1 to 5), `comment`, `status` (`visible` | `hidden`), `hideReason`.
Show only `status: "visible"` in the app. `professionals.rating` is recalculated from visible reviews whenever one is added, changed or removed.

---

## 5. Communication, content and settings

| Collection | Fields |
|---|---|
| **templates** | `name`, `event` (e.g. `booking_confirmed`), `channel` (`push` \| `sms` \| `email`), `subject`, `body` (supports `{{name}}`, `{{code}}`, `{{date}}`), `isActive` |
| **broadcasts** | `title`, `body`, `channel`, `audience` (`customers` \| `professionals` \| `all`), `city`, `total`, `delivered`, `failed`, `simulated`, `sentBy`. Doubles as the delivery log |
| **banners** | `title`, `imageUrl`, `link`, `order`, `isActive` |
| **faqs** | `question`, `answer`, `order`, `isActive` |
| **contentpages** | `key` (unique: `terms`, `privacy`, `cancellation_policy`, `refund_policy`, `about`), `title`, `body`, `isActive` |
| **settings** | `{ key (unique), value (object) }`, one document per group (below) |
| **counters** | `{ _id: "BK" \| "EN" \| "PAY" \| "TK", seq }`, source of readable codes |
| **auditlogs** | `admin`, `adminName`, `role`, `action`, `module`, `targetId`, `details`, `ip`, `createdAt`. Admin activity trail; not for the app |

**settings groups** (defaults used when a key is missing):

- `pricing`: `commissionPercent` 15, `defaultTaxPercent` 18, `defaultVisitCharge` 199
- `matching`: `matchSkill`, `matchLocation`, `matchAvailability` (true), `requestTimeoutMins` 10, `autoAssign` true, `manualFallback` true, `maxProfessionalsPerRequest` 3, `noResponseAlertHours` 24
- `app`: `supportPhone`, `supportEmail`, `supportWhatsapp`, `supportHours`, `androidLatest`, `androidMin`, `iosLatest`, `iosMin`, `forceUpdate`, `maintenanceMode`

The app should read `settings.app` on startup: if its version is below the minimum and `forceUpdate` is true, block it; if `maintenanceMode` is true, show a maintenance screen.

---

## 6. Business rules the app must respect

1. **Blocked customers** (`status: blocked`) cannot log in or book. **Professionals** only receive jobs when `status = active` **and** `isAvailable = true`.
2. **Only active** categories, sub-categories, services and service areas are shown to users.
3. **Booking status flow:** `pending → assigned → in_progress → completed`; `cancelled` is possible before completion and needs a reason. Every change appends to `timeline`. `assigned`, `in_progress` and `completed` require a professional.
4. **Price snapshot:** copy price, visit charge and tax into the booking when it is created (see the price lookup in section 3).
5. **Matching:** use `settings.matching`. Candidates are professionals whose `skills` include the service's category, whose `city` matches the booking, and who are available.
6. **Payments:** compute `commissionAmount` from `settings.pricing.commissionPercent` at payment time. Keep `bookings.paymentStatus` in step. Refunds go through the admin or a refund API, never by editing `status` directly.
7. **Codes** (`BK-`, `EN-`, `PAY-`, `TK-`) come from `counters` by atomically incrementing `seq`. Do not generate them any other way.
8. **Never expose to the app:** `admins`, `auditlogs`, `complaints.notes` where `internal` is true, `customers.blockedBy`, or password hashes.
9. **Delete protections** exist in the admin API (for example a service with bookings can't be deleted). Prefer `isActive: false` in the app flows.

## 7. Fields the mobile app will probably need to add

These are not in the schema today, because there is no mobile app yet. Agree them with whoever owns the API before adding:

- `customers` and `professionals`: OTP or login fields, `deviceTokens[]` (push), `lastLoginAt`.
- `professionals`: bank or UPI details for payouts, current location if live tracking is wanted.
- `bookings`: `otpToStart` or a completion code, rating-given flag.
- Job requests: a collection for "offered to professional X, accept or decline by time T" if auto-matching is built (the matching settings exist, but the offers themselves are not stored yet).

## 8. Sample data

Run these in `server/` to create a full sample dataset: `node src/seed.js`, `node src/seed-customers.js`, `node src/seed-all.js`. Seed files in `server/src/` show the exact shape of every document.

## Roles, permissions and company modules

Nothing about who can do what is fixed in code. It is stored per company:

**`companies.modules`** (array of module keys, e.g. `bookings`, `payments`): the features a company may use, set by the super admin. If the field is missing the company has every module. `dashboard` and `admins` (users and roles) are always on.

**`roles`** (one document per role per company):

| Field | Meaning |
|---|---|
| `company` | Owner company (every role belongs to exactly one) |
| `key` | Short id, unique within the company, e.g. `front_desk`. This is what `admins.role` holds |
| `name`, `description` | Shown in the panel |
| `permissions` | `{ "<module>": ["view","create","edit","delete"] }` |

`admins.role` is `super_admin` (one, platform wide), `company_admin` (built in: everything the company's modules allow) or the `key` of a role in the same company. A user's effective access = their role's permissions limited to the company's enabled modules, worked out on every request, so changes apply at once. A new company gets starting roles (Operations, Finance, Support) that it can edit or delete. Only a company admin can manage roles, and nobody can give a role with more access than they have themselves.
