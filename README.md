# EatZy

A food delivery platform for restaurants and home cooks, with calories and protein shown on every dish.

Angular 21 client, Express 5 + MongoDB API, live updates over Socket.IO.

## What each person can do

| Role | What they get |
|---|---|
| Customer | Search kitchens and dishes, order, share a group order by link, track it live, rate it, earn reward points, request a meal plan, see a 30-day nutrition summary |
| Restaurant or home chef | Manage the kitchen profile and menu, accept and cook orders, pause orders, see sales |
| Delivery partner | Go online, claim ready orders, mark pickup and delivery, see earnings |
| Admin | Approve kitchens, activate paid meal plans, see sales and accounts |

Payment is collected at the door. Meal plans are paid outside the app and then activated by an admin. There is no online payment gateway yet.

## Run it locally

You need Node.js 20.19 or newer and MongoDB.

```bash
# API, on http://localhost:5000
cd server
npm install
cp .env.example .env      # then set MONGO_URI and JWT_SECRET
npm run seed              # demo kitchens and accounts, for an empty database
npm start

# Web app, on http://localhost:4200 (second terminal)
cd client
npm install
npm start
```

### Demo accounts

Created by `npm run seed`. The password is `password123` unless you set `SEED_PASSWORD`.

| Role | Email |
|---|---|
| Customer | `john@user.example` |
| Restaurant owner | `meera@saffron.example` |
| Rider | `rider1@riders.example` |

Never leave demo accounts with the default password on a public site.

### Make an admin

Admins cannot sign up through the site.

```bash
cd server
ADMIN_EMAIL=you@yourdomain.com ADMIN_PASSWORD='at least 12 characters' npm run create-admin
```

Run it without the two variables to list the current admin accounts.

## Settings

Set these in `server/.env`, or in your host's environment settings.

| Variable | Required | Meaning |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Long random string used to sign logins |
| `PORT` | no | API port, default 5000 |
| `CLIENT_ORIGINS` | no | Comma-separated sites allowed to call the API |
| `DELIVERY_FEE` | no | Default 39 (rupees) |
| `FREE_DELIVERY_FROM` | no | Default 499 |
| `RIDER_PAYOUT` | no | Paid to the rider per delivery, default 40 |

Plan prices and the meal credit cap are in `server/lib/plans.js`.

## Make it your own

- Name, headline and support email: `client/src/app/core/brand.ts`
- Colours and fonts: the variables at the top of `client/src/styles.css`
- Browser title and description: `client/src/index.html`, and the icon in `client/public/favicon.svg`
- API address used in production: `client/src/app/core/api.config.ts`

## Test

```bash
cd server
npm test
```

The tests need a local MongoDB. They **drop** the database they run against, `eatzy_test` by default, so never point `TEST_MONGO_URI` at real data.

## Deploy

1. **API** (Railway or any Node host): root directory `server`, start command `npm start`. Set `MONGO_URI` and `JWT_SECRET` first; the server will not start without them.
2. **Web app** (Vercel): root directory `client`, build command `npm run build`. `client/vercel.json` handles the rest.
3. Deploy the API before or together with the web app. The new web app does not work with the old API.

### Upgrading a database from the earlier version

```bash
cd server
npm run upgrade-data      # fills in dish categories, veg markers and descriptions; deletes nothing
```

Do **not** run `npm run seed -- --reset` on real data. It wipes the database.
