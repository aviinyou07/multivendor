# 🛒 Enterprise Multi-Vendor Ecommerce Monolith API Specification & Handbook

Welcome to the official, enterprise-grade backend engineering blueprint and developer handbook for the **Multi-Vendor Monolithic Ecommerce Marketplace Platform**. 

This system is built using an ultra-robust monolithic architecture focusing on sub-millisecond execution, strict ACID database consistency, cryptographically isolated authentication, and double-entry transaction safety. It is written in Node.js (v22+) utilizing Express.js and communicates with a MySQL 8.0+ engine through raw, optimized SQL queries using `mysql2/promise` to achieve zero ORM overhead.

---

## 🗺️ System Architecture & Module Boundaries

This monolithic codebase is structured as a **Modular Monolith**. Each directory in `src/modules` contains its own self-contained domain boundaries (routes, controllers, queries, and validation schemas), while sharing a common database pool, logger, and job queues.

```mermaid
graph TD
    subgraph Client Layer
        FE[Frontend Application]
    end

    subgraph Security & Access
        AuthM[Auth Middleware & Role Guards]
        RL[Rate Limit Guards]
    end

    subgraph Monolithic Modules
        AuthMod[1. Authentication & Sessions]
        UserMod[2. User Profiles]
        ProdMod[3. Products Catalog]
        CatMod[4. Category Hierarchy]
        RankMod[5. Rank & Search Engine]
        CartMod[6. Shopping Cart & Stock Lock]
        CouponMod[7. Coupon Campaigns]
        OrderMod[8. Checkout Pipeline]
        ShipMod[9. Shipping & Logistics]
        PayoutMod[10. Vendor SaaS & Ledger]
        AdsMod[11. Sponsored Ads Engine]
        BannerMod[12. Banner Layouts]
        WishMod[13. Wishlist Management]
        RevMod[14. Verified Reviews]
        SupportMod[15. Threaded Support Tickets]
        NotifMod[16. In-App Notifications]
    end

    subgraph Core Utilities & Services
        DB[(MySQL 8.0 ACID Database)]
        Jobs[Background Jobs Poller]
        Log[Winston Structured Logs]
    end

    FE --> RL
    RL --> AuthM
    AuthM --> AuthMod
    
    AuthMod & UserMod & ProdMod & CatMod & RankMod & CartMod & CouponMod & OrderMod & ShipMod & PayoutMod & AdsMod & BannerMod & WishMod & RevMod & SupportMod & NotifMod --> DB
    
    OrderMod --> Jobs
    ShipMod --> Jobs
    Jobs --> NotifMod
    DB -.-> Jobs
```

### Domain Modules Directory

| # | Module | Scope & Responsibility | Primary Tables Involved |
|---|---|---|---|
| **1** | **Authentication & Sessions** | High-security actor registration, OTP verification, forgotten passwords, token signature generation, and stateful login history audits. | `users`, `user_sessions`, `login_history`, `password_resets` |
| **2** | **Users & Profiles** | Profile updates, address directories, performance analysis, security logs. | `users`, `addresses`, `audit_logs` |
| **3** | **Products & Catalog** | Multi-variant catalog management, SKU generator, category taxonomy mapping, related products recommendations, and queries logging. | `products`, `product_variants`, `product_images`, `variant_attributes`, `recently_viewed_products` |
| **4** | **Category Hierarchy** | Adjacency list parent-child category tree mappings, custom SEO slugs, parent banners inherits. | `categories` |
| **5** | **Ranking Engine** | Analytical ranking algorithm scoring CTR, sales conversion rates, vendor ratings, shipping promptness, and sponsored subscription boosts. | `product_rank_scores` |
| **6** | **Shopping Cart** | Stateful cart items, temporary inventory locks, checkout item reservations. | `carts`, `cart_items`, `cart_reservations` |
| **7** | **Coupons & Promotions** | Automated campaign validators capping discounts based on min-orders, usage thresholds, and total max-discount value constraints. | `coupons`, `user_coupon_usages` |
| **8** | **Checkout & Orders** | Multi-vendor transactional stock deduction (`FOR UPDATE`), tax processing, payment ledger registries, cancellation, and payment retry managers. | `orders`, `order_items`, `payments` |
| **9** | **Shipping & Logistics** | Label printers, courier dispatcher, split vendor fulfillment nodes, AWB tracking, Delhivery hooks. | `shipments`, `shipment_tracking_logs` |
| **10** | **Vendor SaaS Portal** | Subscriptions plans, multi-vendor commission rates, ledgers, payouts audits, flash-sales pipelines. | `vendors`, `vendor_subscriptions`, `subscription_plans`, `vendor_transactions`, `vendor_payouts`, `flash_sales` |
| **11** | **Sponsored Ads Engine** | Advertising campaigns setup, click logs, CTR score updates, vendor bid ledgers. | `ad_campaigns`, `ad_spend_log` |
| **12** | **Marketing Banners** | Carousel promotions, category banners, banner active date tags. | `banners` |
| **13** | **Wishlist System** | Catalog wish lists, folder groupings, alerts on drop prices. | `wishlist` |
| **14** | **Verified Reviews** | Star ratios, post-delivery verified reviews, review validation. | `reviews` |
| **15** | **Customer Support** | Multi-actor support tickets, threaded agent-user message boards. | `support_tickets`, `ticket_messages` |
| **16** | **In-App Notifications** | Job-polled alert triggers, automated email triggers, client notification feeds. | `notifications`, `background_jobs` |
| **17** | **System Audits & Logs** | Central health indicators, system warning indexes, administrative activities track. | `system_logs`, `admin_activity_logs` |

---

## ⚙️ Environment Variables Specification

The system uses `joi` to strictly validate all environment variables at boot time. Any missing or malformed variable will stop the process instantly.

| Variable Name | Required | Default Value | Format / Validation Rules | Purpose & Scope |
|---|---|---|---|---|
| `PORT` | No | `5000` | Positive Integer | The port the Express application server listens on. |
| `NODE_ENV` | No | `development` | `production`, `development`, `test` | Controls logging level, verbose error stack outputs, and secure cookies behaviors. |
| `DB_HOST` | **Yes** | - | Valid Hostname or IP | Host address of the MySQL database engine. |
| `DB_PORT` | No | `3306` | Positive Integer | The port of the MySQL service. |
| `DB_USER` | **Yes** | - | String | The database user credential. |
| `DB_PASSWORD` | No | `""` | String (Allows empty) | The database authentication password. |
| `DB_NAME` | **Yes** | - | String | The specific schema database name. |
| `DB_CONNECTION_LIMIT`| No | `10` | Positive Integer | Maximum number of concurrent connections in the database pool. |
| `CUSTOMER_JWT_SECRET`| **Yes** | - | Min 32-char crypt key | Secrets for signing Customer role JWT credentials. |
| `VENDOR_JWT_SECRET` | **Yes** | - | Min 32-char crypt key | Secrets for signing Vendor role JWT credentials. |
| `ADMIN_JWT_SECRET`  | **Yes** | - | Min 32-char crypt key | Secrets for signing Admin role JWT credentials. |
| `CLOUDINARY_CLOUD_NAME`| **Yes**| - | String | Cloudinary cloud account namespace. |
| `CLOUDINARY_API_KEY` | **Yes** | - | String | Cloudinary API authorization key. |
| `CLOUDINARY_API_SECRET`| **Yes**| - | String | Cloudinary API cryptographic secret key. |
| `RAZORPAY_KEY_ID`   | **Yes** | - | String | Payment gateway key ID. |
| `RAZORPAY_KEY_SECRET`| **Yes** | - | String | Payment gateway API signature secret. |
| `RAZORPAY_WEBHOOK_SECRET`| No | `""` | String | Validates webhook payload origin checks. |
| `CORS_ALLOWED_ORIGINS`| No | `""` | Comma-separated URIs | Cross-Origin resource permissions lists. |
| `SMTP_HOST`         | No | `""` | Hostname / IP | Mail Server Host. Emails are skipped if not configured. |
| `SMTP_PORT`         | No | `587` | Integer | Mail Server Port. |
| `SMTP_USER`         | No | `""` | String | Mail service login email. |
| `SMTP_PASS`         | No | `""` | String | Mail service login password. |

---

## 🔒 Isolated Role Privilege Separation & Auth Flows

To prevent **IDOR (Insecure Direct Object Reference)** and **Privilege Escalation** vulnerabilities, the system implements **Cryptographic Role Separation**:

1. **Dedicated Keys**: Customers, Vendors, and Admins are authenticated using completely distinct JWT secrets: `CUSTOMER_JWT_SECRET`, `VENDOR_JWT_SECRET`, and `ADMIN_JWT_SECRET`. 
2. **Access Isolation**: A JWT signed for a Customer *cannot* be used to access Vendor routes, even if the user records match. The route guards decrypt keys against specific role secrets, blocking cross-role token reuse at the cryptography layer.

### Authorization Headers Format

The frontend MUST pass the Bearer JWT in the standard HTTP header:
```http
Authorization: Bearer <your_jwt_access_token>
```

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend Client
    participant Router as Express Router
    participant AuthM as Auth Middleware
    participant Controller as Controller Handler
    
    Client->>Router: GET /api/vendor/dashboard with Authorization: Bearer <Token>
    Router->>AuthM: Extract token & resolve requested route permissions
    Note over AuthM: Route demands VENDOR privilege.<br/>AuthM attempts decryption ONLY using VENDOR_JWT_SECRET.
    alt Decryption Fails (e.g. valid Customer token used)
        AuthM-->>Client: HTTP 403 Forbidden {"success":false, "message":"Access restricted to vendor privilege."}
    else Decryption Succeeds
        AuthM->>Controller: req.user = { id, role, email }
        Controller->>Client: HTTP 200 OK with SaaS Dashboard Data
    end
```

---

## 📊 Standardized API Contract & Integration Notes

To prevent data-structure guessing games, all API responses return a strictly standardized layout.

### Success Envelope (HTTP 2xx)

*Contains `success: true`, a friendly developer `message`, and the envelope `data`. Large listings include a `pagination` metadata object.*

```json
{
  "success": true,
  "message": "Products retrieved successfully.",
  "data": [
    {
      "id": 1,
      "name": "Nexus Pro 5G",
      "slug": "nexus-pro-5g-177959212",
      "sale_price": 34999.00
    }
  ],
  "pagination": {
    "totalItems": 1,
    "itemsPerPage": 10,
    "currentPage": 1,
    "totalPages": 1
  }
}
```

### Error Envelope (HTTP 4xx / 5xx)

*Contains `success: false`, a readable error `message`, and an optional validation errors map under `errors` if validation failed.*

```json
{
  "success": false,
  "message": "Validation failed on checkout inputs.",
  "errors": {
    "shipping_address_id": "Address ID must be a positive integer.",
    "items": "A product must have at least one variant configuration."
  }
}
```

### 🧭 Timezone & Currency Guidelines

> [!IMPORTANT]
> **Timezone Standards**:
> - **Storage**: Every date and timestamp is normalized and saved in the database in **UTC (Coordinated Universal Time)** format.
> - **Exchange**: The API transfers dates as ISO 8601 strings (e.g. `2026-05-24T14:44:03Z`).
> - **Client Guidelines**: Frontend developers **MUST** parse raw UTC dates and convert them to the end user's local operating system time zone at the rendering layer. Never send localized timezone strings to the backend!

> [!TIP]
> **Currency & Money Math Rules**:
> - **Database Definition**: Every price, discount, payout, and balance uses the exact **`DECIMAL(10, 2)`** type to prevent precision loss.
> - **Floating Point Danger**: Never perform financial operations on raw JavaScript float values (e.g., `0.1 + 0.2 // equals 0.30000000000000004`).
> - **Frontend Guidelines**: Perform math calculations by multiplying floating amounts by 100 to operate on safe **integers** (representing values in cents/paise), and divide by 100 before rendering. When displaying monetary values, format strings using standard locale formatters:
>   ```javascript
>   const formatINR = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value);
>   ```

---

## 🏁 State Machines & Core Pipelines

### 1. Shipment Fulfillment & Logistics State Machine

A shipment is strictly bound to the following forward-only state engine:

```mermaid
stateDiagram-v2
    [*] --> pending : Vendor Order Confirmed
    pending --> label_created : Vendor generates AWB (shipping.controller.js)
    label_created --> picked_up : Courier picks up parcel
    picked_up --> in_transit : Hub transit updates
    in_transit --> out_for_delivery : Assigned to delivery agent
    out_for_delivery --> delivered : Package received by client (Terminal State)
    out_for_delivery --> failed : RTO / Delivery attempts failed (Terminal State)
    
    note right of delivered
        - Order Status updates to 'delivered'
        - COD payment marked 'paid'
        - Vendor earnings credited to ledger
    end note
```

#### State Transition Constraints
1. **Forward-Only**: Statuses must only move *forward* in rank (e.g., `picked_up` can go to `in_transit`, but `in_transit` cannot go back to `picked_up`).
2. **Terminal Locks**: Once status reaches `delivered` or `failed`, it is frozen. No further updates are permitted.
3. **Triggered Ledger**: When all partial shipments of an order reach the `delivered` status:
   - For COD orders, the payment record status is updated to `paid`.
   - The vendor's ledger account is automatically credited with their net earnings (total item value minus platform commissions).

---

### 2. Transactional Order Checkout & Payment Lifecycle

This pipeline is protected by strict database transactions to guarantee data consistency.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend Client
    participant API as Checkout Route
    participant DB as MySQL Database
    participant RP as Razorpay Gateway

    Client->>API: POST /api/orders (Address, Items, Coupons, method)
    Note over API: Start Transaction
    API->>DB: Lock Inventory Rows (SELECT FOR UPDATE)
    alt Inventory Unavailable
        DB-->>API: Out of Stock
        Note over API: Transaction Rollback
        API-->>Client: HTTP 400 Out of stock error (Standard Envelope)
    else Inventory Reserved
        API->>DB: Deduct items stock count
        API->>DB: Validate Coupon & Apply discount limits
        API->>DB: Insert Order & Payment records (status: pending)
        Note over API: Commit Transaction (Zero orphaned reservations)
        
        alt Payment Method is COD
            API->>DB: Auto-transition order to 'confirmed'
            API-->>Client: HTTP 201 Created (Order confirmed instantly)
        else Payment Method is RAZORPAY
            API->>RP: Initialize Gateway Transaction Order
            RP-->>API: Return payment_order_id
            API-->>Client: HTTP 201 Created (with razorpay_order_id)
            
            Client->>RP: Launch Razorpay Checkout Form Modal
            RP-->>Client: Return payment_id, signature
            Client->>API: POST /api/orders/payments/verify
            
            alt Cryptographic Signature Valid
                API->>DB: Update order to 'confirmed' & payment to 'paid'
                API-->>Client: HTTP 200 OK (Payment Verified!)
            else Signature Invalid / Fake
                API-->>Client: HTTP 400 Bad Request (Invalid signature)
            end
        end
    end
```

---

## 🪝 Webhooks Documentation

Webhooks operate on reverse pipelines where third-party providers call our server to update operational states asynchronously.

### 1. Payment Verification Webhook (Razorpay)
*Endpoint:* `POST /api/orders/webhooks/razorpay`

#### Header Verification
Webhooks from Razorpay include an `x-razorpay-signature` header. You **MUST** compute a dynamic HMAC hex digest using your `RAZORPAY_WEBHOOK_SECRET` and match it against this header:
```javascript
const crypto = require('crypto');
const expectedSignature = crypto
  .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
  .update(JSON.stringify(req.body))
  .digest('hex');
```

#### Payload Format
```json
{
  "entity": "event",
  "account_id": "acc_BF412589632",
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_FN5478963214",
        "amount": 3499900,
        "currency": "INR",
        "status": "captured",
        "order_id": "order_EK5241785210",
        "email": "customer@marketplace.com"
      }
    }
  }
}
```

### 2. Logistics Transit Status Webhook (Delhivery Carrier)
*Endpoint:* `POST /api/vendor/webhooks/delhivery`

Used to track delivery milestones from the carrier network and update our shipment tracking database dynamically.

#### Payload Format
```json
{
  "awb": "AWB-177959212001",
  "status": "in_transit",
  "remarks": "Package arrived at regional sorting hub facility.",
  "location": "Transit Hub Mumbai West",
  "timestamp": "2026-05-24T14:44:03.000Z"
}
```

---

## 🖼️ Cloudinary Image Upload Guidelines

To support merchant listing creations, images must be uploaded to Cloudinary:

1. **Size Thresholds**: Uploads are restricted to a maximum size of **5MB** per file.
2. **Supported Formats**: Only standard web formats are supported: `JPEG`, `JPG`, `PNG`, and `WEBP`.
3. **Upload Options**:
   - **Binary Multipart Upload (Recommended)**: Use standard `multipart/form-data` encoding. The route processes upload streams directly to Cloudinary via memory buffers.
   - **Base64 String Payload**: You can upload base64 image strings. If you use base64, verify that the string is properly formatted:
     `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...`

---

## 🪚 Common Frontend Mistakes & Best Practices

1. **Floating Point Rounding Errors**:
   - *Mistake*: Directly summing up item unit prices on the frontend (e.g. `10.99 * 3 = 32.969999999999999`).
   - *Best Practice*: Perform monetary calculations in cents/paise (multiply by 100, do math, divide by 100).
2. **Missing Checkout Idempotency Keys**:
   - *Mistake*: Sending a POST request to `/api/orders` without an `x-idempotency-key` header, allowing users to submit duplicate orders if they double-click the checkout button.
   - *Best Practice*: Generate a unique UUID for the checkout page lifecycle and attach it as the `x-idempotency-key` header in all POST checkout requests.
3. **Unauthorized Global Token Storage**:
   - *Mistake*: Storing access tokens in standard `localStorage` contexts, exposing the tokens to XSS attacks.
   - *Best Practice*: Store JWT tokens in memory (React state) and use HTTP-Only secure cookies for refresh sessions.
4. **Invalid Error Boundary Checks**:
   - *Mistake*: Assisting error state styling only by reading the standard HTTP status codes.
   - *Best Practice*: Read the structured API response body first. Check for `success: false` and render messages from the nested payload wrapper.

---

## 🛠️ Exponential Backoff & Retry Strategies

To handle intermittent payment gateway failures or network dropouts, implement the **Exponential Backoff & Jitter Retry Strategy**:

1. **Never Immediate**: Avoid retrying network requests immediately in a tight loop. This can cause client-side connection pooling exhaustion or server rate limiting.
2. **Wait Backoff**: Calculate retry delays dynamically:
   $$\text{Delay} = \text{base} \times 2^{\text{attempt}} + \text{random\_jitter}$$
   *Example:* 1st retry: 1s wait, 2nd retry: 2s wait, 3rd retry: 4s wait, etc.

### Payment Failures Recovery Flow
If a checkout transaction fails on the gateway page:
1. **Do NOT throw away the order record** or force the user to build their shopping cart again.
2. The order is securely stored in a `pending_payment` state.
3. Redirect the user to the order history dashboard and query:
   `POST /api/orders/:id/retry-payment`
4. This endpoint returns a new `payment_order_id`, allowing the client to retry the payment without re-booking the stock!

---

## 🧪 Postman Integration & Verification Guide

This repository contains a dynamic, auto-synchronizing Postman ecosystem within the [postman/](file:///d:/multivendor/backend/postman) directory.

### Quick Start Guide

1. **Locate Files**:
   - **Main Collection**: [collection.json](file:///d:/multivendor/backend/postman/collection.json) (Contains 11 module folders, pre-configured with 110 endpoints, automatic auth captures, pre-request auto-login scripts, and live response mock payload examples).
   - **Environment Configuration JSON Profiles**:
     - **Local**: [local.postman_environment.json](file:///d:/multivendor/backend/postman/local.postman_environment.json)
     - **Staging**: [staging.postman_environment.json](file:///d:/multivendor/backend/postman/staging.postman_environment.json)
     - **Production**: [production.postman_environment.json](file:///d:/multivendor/backend/postman/production.postman_environment.json)
2. **Import Files into Postman**:
   - Open Postman, click **Import**, and drag-and-drop the files.
3. **Execute Requests**:
   - Select the **Multi-Vendor Marketplace - Local** environment.
   - The collection will **automatically log in** and fetch valid tokens for Customers, Vendors, and Admins under the hood as needed!

---

## 🚢 Production Deployment & Server Maintenance

To deploy the platform securely in a production environment, follow these steps:

### 1. Production Config Checks
- Verify that `NODE_ENV` is set to `production`.
- Confirm that `CORS_ALLOWED_ORIGINS` is configured with your secure client domains.
- Set all `JWT_SECRET` strings to long, cryptographically secure 256-bit random keys.

### 2. Run Database Migrations
Deploy schema structures securely to production:
```bash
npm run db:migrate
```

### 3. Setup PM2 Process Manager
Run the Express monolith under PM2 cluster modes to enable automated zero-downtime restarts and load balancing:
```bash
npm install -g pm2
pm2 start src/server.js --name "multivendor-monolith" -i max --env production
pm2 save
pm2 startup
```

### 4. Nginx Reverse Proxy Setup
Map secure traffic over SSL using Let's Encrypt certificates to port `5000`:
```nginx
server {
    listen 80;
    server_name api.multivendor-marketplace.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name api.multivendor-marketplace.com;

    ssl_certificate /etc/letsencrypt/live/api.multivendor-marketplace.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.multivendor-marketplace.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

---

*Compiled by the Platform Engineering Group. For API changes, verify all updates against the automated test suite (`npm test`) before committing.*
