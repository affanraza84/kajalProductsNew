# Kajal Bakery (`kajalproducts`)

A Next.js web application for **Kajal Bakery** (*Kajal's Bake & Bliss*) — showcasing artisanal eggless cakes, handcrafted cookies, bakery outlets, customer reviews, a shopping cart with Razorpay checkout, and a MongoDB-backed contact form.

## Tech Stack

- **Framework:** [Next.js 15](https://nextjs.org/) (App Router, Turbopack in dev) with React 19 & TypeScript
- **Styling & Animations:** Tailwind CSS, Framer Motion (`framer-motion`, `motion`), `lucide-react`, `react-icons`, `sonner`
- **Authentication:** [Clerk](https://clerk.com/) (`@clerk/nextjs`)
- **Database:** MongoDB with [Mongoose](https://mongoosejs.com/)
- **Payments:** [Razorpay](https://razorpay.com/)

## Features

- **Home (`/`):** Welcome banner, hero section, stats, featured cakes and cookies, specialties, customer reviews, and team/instructors.
- **Products (`/products`):** Full catalog of cakes and cookies with interactive cards, cart actions, custom order modal, and review modal.
- **Cookies (`/cookies`):** Dedicated cookie collection view.
- **Outlets (`/outlets`):** Store locations, hours, contact numbers, and map links (Budhiyakhad & Bada Chowk branches in Giridih, Jharkhand).
- **Cart & Checkout (`/cart`):** Cart management (`CartContext`) with quantity controls, recommendations, and Razorpay payment integration via `/api/razorpay/order`.
- **Contact (`/contact`):** Inquiry form persisted to MongoDB via `/api/contact`.

## Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- **MongoDB** connection string (for the `/api/contact` endpoint)
- **Clerk** account keys (for authentication)
- **Razorpay** API keys (for `/cart` checkout)

## Getting Started

1. **Install dependencies:**

   ```bash
   cd kajalProductsNew
   npm install
   ```

2. **Configure environment variables:**

   Create a `.env.local` file inside `kajalProductsNew/` with the following variables:

   ```env
   # Clerk Authentication
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...

   # MongoDB (used by /api/contact)
   MONGODB_URI=mongodb+srv://...

   # Razorpay (used by /cart and /api/razorpay/order)
   NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```

3. **Run the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

Run these commands from `kajalProductsNew/`:

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server with Turbopack |
| `npm run build` | Create an optimized production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint checks |

## Project Structure

```text
kajalProductsNew/
├── public/                 # Static assets and product/outlet images
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── contact/    # POST /api/contact (MongoDB)
    │   │   └── razorpay/   # POST /api/razorpay/order
    │   ├── cart/           # Cart & Razorpay checkout page
    │   ├── components/     # UI and page section components
    │   ├── contact/        # Contact form page
    │   ├── cookies/        # Cookies collection page
    │   ├── outlets/        # Bakery outlets page
    │   ├── products/       # Cakes & cookies catalog page
    │   ├── layout.tsx      # Root layout with Clerk, Cart, and Review providers
    │   └── page.tsx        # Home page
    ├── context/            # CartContext and ReviewContext
    ├── data/               # Static product data (cakes.ts, cookies.ts)
    ├── lib/                # Database connection helper (dbConnect.tsx)
    ├── models/             # Mongoose schemas (Contact.ts)
    └── middleware.ts       # Clerk authentication middleware
```
