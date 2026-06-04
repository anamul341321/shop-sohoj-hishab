## Goal
Apps ta ekta sundor, sohoj, warm-light themed dokan management e poriborton kora — jaate cash, baki, stock, bikri, lav-loss ekjaigai dekha jay.

## 1. Warm Light theme (global)
- `src/styles.css` update: warm cream background (#faf8f5), gold accent (#c9a84c), sandy brown text (#8b7355), soft shadows
- All semantic tokens (primary, secondary, accent, muted, card) re-tuned for warm palette
- Gradient + shadow tokens (`--gradient-primary`, `--shadow-elegant`, `--shadow-glow`) regenerated

## 2. Session flow — auto carry
- `session.tsx` opening screen: ager session er closing amounts auto-load (already in `account_balances`)
- Sudhu ekta "নিশ্চিত করে দোকান চালু করুন" button — confirm korlei start, edit korte chaile pencil icon
- Optional "নতুন খাত যোগ করুন" thakbe but collapsed by default

## 3. Baki khata upgrade
- `customers` table e column add: `photo_url`, signature collum already nai — migration lagbe
- `customer_ledger` already `item_name`, `amount`, `note` ache — UI te item list better dekhabo
- Customer detail page (`baki.$customerId.tsx`):
  - Top e photo + naam + phone + total baki
  - Item-wise list (ki nilo, koto tk, kobe)
  - "পরিশোধ করুন" button → signature pad (canvas) optional → mark paid
  - Paid entries e green "✓ পরিশোধিত" badge

## 4. Stock / Product categories
- `products` table e `category` column add: `general` | `recharge` | `flexiload` | `electric` | `card` | `other`
- Product list e category filter chips
- Recharge/flexiload er jonno alada quick-entry shortcut (already `quick.tsx` and `banking.tsx` ache — link kore dibo)

## 5. Home dashboard refresh
- `index.tsx` (`/`) → premium warm card grid:
  - Big card: "আজকের লাভ" (today's profit = sales total - cost)
  - 2x2 grid: মোট ব্যালেন্স / আজকের বিক্রি / মোট বাকি / স্টক ভ্যালু
  - Quick actions: বিক্রি / বাকি / রিচার্জ / স্টক
  - Bottom: recent 5 transactions

## 6. Files touched
- `src/styles.css` (theme rewrite)
- `src/routes/_app/session.tsx` (auto-carry + simpler UI)
- `src/routes/_app/baki.$customerId.tsx` (photo, signature, item view)
- `src/routes/_app/baki.index.tsx` (better cards w/ photo)
- `src/routes/_app/products.index.tsx` + `products.add.tsx` (category)
- `src/routes/_app/dashboard.tsx` ba `index.tsx` (new home)
- 1 migration: `customers.photo_url`, `products.category`

## Out of scope (ei round e na)
- Push notification, multi-user, export PDF — pore alada turn e

Apnar approval pelei kaj shuru korbo. Kichu change/add korte chaile bolen.