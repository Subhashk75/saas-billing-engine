Multi-Tenant SaaS Billing & Subscription Engine
A production-ready multi-tenant SaaS platform with tenant isolation, usage-based metering, and Stripe-powered billing.

Version 1.0.0 | Node 18.x | React 18.x | MIT License

Table of Contents
1.Overview
2.Features
3.Tech Stack
4.Architecture
5.Getting Started
6.Environment Setup
7.API Documentation
8.Database Schema
9.Testing
10.Deployment
11.Contributing


1. Overview
This is a complete multi-tenant SaaS billing engine that handles subscription plans, usage-based metering, and Stripe payment integration. Each tenant is strictly isolated with no data leakage between tenants. The system enforces plan limits in real-time and provides a comprehensive billing dashboard.

Difficulty Level: Advanced (4/4)

2. Features
   Core Features : 
        Complete Tenant Isolation - Middleware-enforced data separation

        Stripe Integration - Subscription management with test mode support

        Usage Metering - Real-time API call tracking and budget enforcement

        Plan Management - Multiple subscription tiers with custom limits

        Team Management - Role-based access control (owner, admin, member)

        Invoice Management - Automatic invoice generation and PDF downloads

   Technical Features : 
            Idempotent Webhook Processing - Prevents duplicate Stripe event handling

            Real-time Limit Enforcement - Blocks actions when limits exceeded

            MongoDB Aggregation - Efficient usage reporting pipelines

            JWT Authentication - With tenantId and role claims

            Rate Limiting - 429 responses when API budget exceeded

            Atomic Operations - Tenant + owner creation in transactions

    Frontend Dashboard
                Usage gauges (seats, API calls, storage)

                Invoice history table with PDF downloads

                Plan upgrade/downgrade with proration

                Usage trend charts (daily/weekly/monthly)

                Team member management with seat limits

3. Tech Stack
    Backend : 
        Runtime: Node.js 18+

        Framework: Express.js

        Database: MongoDB with Mongoose ODM

        Authentication: JWT with bcrypt

        Payments: Stripe SDK

        Validation: express-validator

        Logging: Winston

        Testing: Jest + Supertest + MongoDB Memory Server

   Frontend :
            Framework: React 18

            Routing: React Router v6

            Styling: TailwindCSS

            Forms: React Hook Form

            Charts: Recharts

            HTTP Client: Axios

            Notifications: React Hot Toast

            Icons: Heroicons / Lucide React


4. Architecture
    Folder Structure :
            saas-billing-engine/
            ├── backend/
            │   ├── src/
            │   │   ├── config/          # Configuration files
            │   │   ├── controllers/      # Route controllers
            │   │   ├── middleware/       # Custom middleware
            │   │   ├── models/          # Mongoose models
            │   │   ├── routes/          # API routes
            │   │   ├── services/        # Business logic
            │   │   ├── utils/           # Utility functions
            │   │   └── app.js           # Main application
            │   ├── tests/               # Test files
            │   ├── .env.example         # Environment variables example
            │   └── package.json
            ├── frontend/
            │   ├── public/
            │   ├── src/
            │   │   ├── components/      # Reusable components
            │   │   ├── pages/           # Page components
            │   │   ├── services/        # API services
            │   │   ├── hooks/           # Custom hooks
            │   │   ├── utils/           # Utility functions
            │   │   ├── App.js           # Main App with routing
            │   │   └── index.js         # Entry point
            │   ├── .env.example         # Environment variables example
            │   └── package.json
            ├── docker-compose.yml        # Docker configuration
            └── README.md


5. Getting Started
     Prerequisites :
            Node.js 18+

            MongoDB 6+

            Stripe account (test mode)

            npm or yarn

            Git

     Installation
        5.1 Clone the Repository  
                git clone https://github.com/yourusername/saas-billing-engine.git
                cd saas-billing-engine
        5.2 Backend Setup
                cd backend
                npm install
                cp .env.example .env
                # Edit .env with your configuration
                npm run dev
        5.3 Frontend Setup
                cd frontend
                npm install
                cp .env.example .env
                # Edit .env with your API URL
                npm start
        5.4 Using Docker (Alternative)
                docker-compose up --build

6. Environment Setup
     Backend (.env) # Server : 
            NODE_ENV=development
            PORT=5000

            # Database
            MONGODB_URI=mongodb://localhost:27017/saas_billing

            # JWT
            JWT_SECRET=your-super-secret-jwt-key-change-this
            JWT_EXPIRE=7d

            # Stripe (Test Mode)
            STRIPE_SECRET_KEY=sk_test_your_stripe_test_key
            STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

     Frontend URL for CORS
            FRONTEND_URL=http://localhost:3000

     Stripe Test Setup
            Create Stripe Account: Sign up at https://stripe.com

            Get API Keys:

            Go to Dashboard -> Developers -> API keys

            Copy Publishable key for frontend

            Copy Secret key for backend

            Configure Webhook (for local development):# Install Stripe CLI
            brew install stripe/stripe-cli/stripe

     Login to Stripe
         stripe login

     Forward webhooks to localhost
          stripe listen --forward-to localhost:5000/api/webhooks/stripe

     Get webhook signing secret
         stripe listen --print-secret

 Create Test Products:
         const stripe = require('stripe')('sk_test_...');

        const plans = [
        { name: 'Free', amount: 0, interval: 'month' },
        { name: 'Pro', amount: 2900, interval: 'month' },
        { name: 'Enterprise', amount: 9900, interval: 'month' }
        ];

        for (const plan of plans) {
        await stripe.products.create({
            name: plan.name,
            default_price_data: {
            currency: 'usd',
            unit_amount: plan.amount,
            recurring: { interval: plan.interval }
            }
        });
        }


7. API Documentation : 
      7.1 Authentication
            Register Tenant + Owner
            POST /api/auth/register
            Content-Type: application/json

            {
            "tenantName": "Acme Inc",
            "slug": "acme-inc",
            "email": "john@acme.com",
            "password": "password123",
            "firstName": "John",
            "lastName": "Doe"
            }


            Response:
            {
            "message": "Registration successful",
            "token": "eyJhbGciOiJIUzI1NiIs...",
            "user": {
                "id": "60d21b4667d0d8992e610c85",
                "email": "john@acme.com",
                "role": "owner",
                "firstName": "John",
                "lastName": "Doe",
                "tenant": {
                "id": "60d21b4667d0d8992e610c86",
                "name": "Acme Inc",
                "slug": "acme-inc",
                "plan": {
                    "tier": "free",
                    "seatsAllowed": 5,
                    "storageGB": 10,
                    "apiBudget": 10000
                }
                }
             }
            }

             Login :::
                POST /api/auth/login
                Content-Type: application/json

                {
                "email": "john@acme.com",
                "password": "password123"
                }

     7.2 Tenants
            Get Current Tenant
            GET /api/tenants/me
            Authorization: Bearer <token>

       7.3 Plans :::::
                List All Plans
                GET /api/plans
                Authorization: Bearer <token>
                Response:
                [
                {
                    "_id": "60d21b4667d0d8992e610c87",
                    "name": "Free",
                    "tier": "free",
                    "price": 0,
                    "interval": "month",
                    "stripePriceId": "price_1J1XYZ...",
                    "limits": {
                    "seats": 5,
                    "storageGB": 10,
                    "apiCallsPerMonth": 10000
                    }
                },
                {
                    "_id": "60d21b4667d0d8992e610c88",
                    "name": "Pro",
                    "tier": "pro",
                    "price": 2900,
                    "interval": "month",
                    "stripePriceId": "price_1J1XYZ...",
                    "limits": {
                    "seats": 20,
                    "storageGB": 100,
                    "apiCallsPerMonth": 50000
                    }
                }
                ]

       7.4 Billing
            Create Subscription :
                POST /api/billing/subscribe
                Authorization: Bearer <token>
                Content-Type: application/json

                {
                "priceId": "price_1J1XYZ...",
                "paymentMethodId": "pm_1J1XYZ..."
                }

           Change Plan
                POST /api/billing/change-plan
                Authorization: Bearer <token>
                Content-Type: application/json

                {
                "newPriceId": "price_1J1XYZ..."
                }
           Cancel Subscription
                POST /api/billing/cancel
                Authorization: Bearer <token>

          Get Current Usage
                GET /api/billing/usage
                Authorization: Bearer <token>
                Response:
                {
                "currentPeriod": {
                    "start": "2024-03-01T00:00:00.000Z",
                    "end": "2024-03-31T23:59:59.999Z"
                },
                "usage": {
                    "api_calls": {
                    "used": 5432,
                    "limit": 10000,
                    "percentage": 54.32
                    },
                    "seats": {
                    "used": 3,
                    "limit": 5,
                    "percentage": 60
                    },
                    "storage_gb": {
                    "used": 2.4,
                    "limit": 10,
                    "percentage": 24
                    }
                }
                }
       Get Invoices
            GET /api/billing/invoices?page=1&limit=10
            Authorization: Bearer <token>

      7.5 Users
         List Users
                GET /api/users
                Authorization: Bearer <token>
         Invite User
            POST /api/users/invite
            Authorization: Bearer <token>
            Content-Type: application/json

            {
            "email": "jane@acme.com",
            "role": "member",
            "firstName": "Jane",
            "lastName": "Smith"
            }

     7.7 Webhooks
            Stripe Webhook Endpoint
            POST /api/webhooks/stripe
            Stripe-Signature: t=...

8. Database Schema
   8.1 Entity Relationship Diagram
            +-----------------+       +-----------------+
            |     Tenant      |       |      User       |
            +-----------------+       +-----------------+
            | _id             |-------| tenantId        |
            | name            |       | email           |
            | slug            |       | passwordHash    |
            | stripeCustomerId|       | role            |
            | plan            |       | firstName       |
            | billingEmail    |       | lastName        |
            | createdAt       |       | isActive        |
            +-----------------+       +-----------------+
                    |                          |
                    |                          |
                    v                          |
            +-----------------+                 |
            |   Subscription  |                 |
            +-----------------+                 |
            | tenantId        |                 |
            | stripeSubscriptionId              |
            | stripePriceId   |                 |
            | status          |                 |
            | currentPeriodStart                |
            | currentPeriodEnd |                |
            | cancelAtPeriodEnd|                |
            +-----------------+                 |
                    |                          |
                    |                          |
                    v                          v
            +-----------------+       +-----------------+
            |   UsageRecord   |       |     Invoice     |
            +-----------------+       +-----------------+
            | tenantId        |       | tenantId        |
            | metric          |       | stripeInvoiceId |
            | value           |       | amount          |
            | recordedAt      |       | currency        |
            | metadata        |       | status          |
            +-----------------+       | pdfUrl          |
                                    | periodStart     |
            +-----------------+       | periodEnd       |
            |  WebhookEvent   |       +-----------------+
            +-----------------+
            | stripeEventId   |
            | type            |
            | payload         |
            | processedAt     |
            | status          |
            +-----------------+

   8.2 Collections
         Tenant 
            {
            _id: ObjectId,
            name: String,
            slug: String (unique),
            stripeCustomerId: String,
            plan: {
                tier: String (enum: ['free', 'pro', 'enterprise']),
                seatsAllowed: Number,
                storageGB: Number,
                apiBudget: Number
            },
            billingEmail: String,
            createdAt: Date
            }

        User
            {
            _id: ObjectId,
            tenantId: ObjectId (indexed),
            email: String (unique),
            passwordHash: String,
            role: String (enum: ['owner', 'admin', 'member']),
            firstName: String,
            lastName: String,
            isActive: Boolean,
            lastLoginAt: Date,
            createdAt: Date
            }

9. Testing
  9.1 Running Tests
        Backend Tests
        cd backend

# Run all tests
    npm test

# Run specific test suites
npm test -- tenantIsolation.test.js
npm test -- webhookIdempotency.test.js
npm test -- usageEnforcement.test.js

# Run tests with coverage
npm test -- --coverage

# Run tests in watch mode
npm test -- --watch


9.2 Test Coverage
  Test Suite	Description	Status
    Tenant Isolation	Proves cross-tenant data cannot be accessed	PASS
    Webhook Idempotency	Duplicate events processed only once	PASS
    Usage Enforcement	429 responses when budget exceeded	PASS
    Stripe Integration	Subscription flow with mocks	PASS
    Atomic Operations	Tenant+owner creation rolls back on failure	PASS

9.3 Sample Test: Tenant Isolation
    test('User cannot access another tenant\'s data', async () => {
    const token1 = generateToken(tenant1._id);
    
    const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${token1}`)
        .expect(200);
    
    expect(res.body.users).toHaveLength(1);
    expect(res.body.users[0].tenantId).toBe(tenant1._id.toString());
    });


10. Deployment 
  10.1 Production Considerations
        Environment Variables

        Use strong JWT secrets

        Enable Stripe live mode keys

        Set NODE_ENV=production

        Configure proper CORS origins

        Database

        Use MongoDB Atlas or managed service

        Enable backups

        Set up monitoring

        Security

        Enable HTTPS

        Implement rate limiting

        Add request logging

        Regular security updates

        Performance

        Add Redis for caching

        Implement database indexes

        Use CDN for static assets

        Enable compression


11. Contributing
 Fork the repository

    Create your feature branch (git checkout -b feature/amazing-feature)

    Commit your changes (git commit -m 'Add amazing feature')

    Push to the branch (git push origin feature/amazing-feature)

    Open a Pull Request

Development Guidelines
    Follow existing code style

    Write tests for new features

    Update documentation

    Ensure all tests pass

    Use meaningful commit messages

Future Improvements
        Caching Layer: Add Redis for rate limiting and session storage

        Background Jobs: Queue system for usage report generation

        Real-time Updates: WebSocket connections for live usage

        Advanced Analytics: Usage patterns and forecasting

        Multi-currency: Support multiple currencies

        API Keys: Programmatic access with API keys

        Webhook Retry: Automatic retry for failed webhooks

        Usage Alerts: Email notifications for limit thresholds

        SSO Integration: SAML/OAuth for enterprise

        Mobile App: React Native companion app