ZAHIRA BOUTIQUE - UPDATED PROJECT
=================================

This project separates the staff administration features into individual pages:

  index.html         Customer shopping website and shared sign-in/register form
  admin.html         Admin home and feature navigation
  products.html      Product add, search, edit and image upload
  new-sale.html      Product selection and sale basket
  payments.html      Payment method, pending payments, employee confirmation and receipt printing
  sales-history.html Sales history (Owner: all sales; Staff: own sales, subject to database RLS)
  employees.html     Owner-only employee access management
  sales-reports.html Owner-only revenue and payment reports

LOGIN SESSION
-------------
The shared src/supabaseClient.js enables persistSession and autoRefreshToken.
Supabase stores the session in browser storage and refreshes access tokens automatically.
The usual one-hour JWT expiry is not the same as a one-hour sign-out timer.
A session can still end if a user signs out or the project has a shorter inactivity/time-box limit.

SUPABASE CREDENTIALS
--------------------
For safety, src/supabaseClient.js contains placeholders.
Before running the website, open src/supabaseClient.js and replace:

  PASTE_YOUR_SUPABASE_PROJECT_URL_HERE
  PASTE_YOUR_SUPABASE_PUBLISHABLE_KEY_HERE

Use your own Project URL and publishable key. Never use a service_role/secret key in browser code.
Do not upload a copy containing credentials to a public location.

RUN LOCALLY
-----------
1. Open this project folder in VS Code.
2. Open Terminal in the project folder.
3. Run: npm install
4. Run: npm run dev
5. Open the local URL Vite prints, commonly http://localhost:5173/.
6. Sign in from the normal customer account section. Owner and Staff roles are checked in Supabase.

DATABASE REQUIREMENTS
---------------------
This project expects the existing Supabase setup from the prior Zahira Boutique work:
- profiles, products, pos_sales, pos_sale_items, user_roles tables
- public.get_my_role() function
- public.get_owner_sales_summary(timestamptz, timestamptz) function
- public.create_pos_sale(jsonb, text, text, text) function
- public.confirm_pos_payment(uuid, text) function
- public.set_staff_access(text, boolean) and public.list_staff_accounts() functions
- RLS policies for products, user_roles, POS sales and sale items
- public product-images Storage bucket and the staff upload policies

Recommended: before allowing Staff accounts to confirm payments, run the SQL patch in:
  supabase/secure_staff_payment_confirmation.sql
This ensures Staff can confirm only sales they created, while Owner can confirm all pending sales.

PAYMENT FLOW
------------
1. Staff selects products in New Sale.
2. The basket's product IDs and quantities are passed to Payments through sessionStorage.
3. The database function reads current prices and validates available stock when creating a pending sale.
4. The employee selects Cash, Bank Transfer or Card.
5. An employee verifies the payment at the actual cash/bank/terminal source before confirming receipt.
6. The database function confirms payment and deducts stock transactionally.
7. A receipt is displayed and can be printed separately.

This is still a development project. Have a responsible adult review the database, staff permissions, customer data handling, and payment process before using it for real customers or real transactions. Do not collect or store card numbers or CVVs.

SALES REPORTS
-------------
The Owner-only Sales Reports page calls get_owner_sales_summary with a selected calendar date range. It displays paid revenue, paid sale count, pending and cancelled counts, and paid revenue by payment method. It can export the summary as CSV. It does not yet include product-level best-seller or employee-ranking reports.
