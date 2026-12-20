# Rokto CTG

**Find blood. Find hope.** A blood donor website for Chattogram, Bangladesh, in English and Bangla.

**Live site: [rokto-ctg.vercel.app](https://rokto-ctg.vercel.app)** (the first visit can take about a minute while the free server wakes up)

![Rokto CTG home page](docs/home.png)

## The problem

When someone needs blood, families often spend hours calling a long list of strangers. Rokto CTG does that work for them. It finds verified donors near the hospital, asks them, and shows the family who said yes.

## How it works

1. **Register.** Donors share their blood group and neighbourhood, never a home address.
2. **Verify.** A reviewer checks each donor's identity and blood group.
3. **Request.** A family asks for blood, and a reviewer checks the request.
4. **Match.** Suitable donors nearby get an alert. If too few respond, the search area widens.
5. **Connect.** When a donor agrees, both sides can see each other's phone number until the request closes.

## Features

**For people who need blood**

- Search verified donors by blood group, area and distance
- Send a request and follow every step
- See open requests on a map

**For donors**

- Pause or resume alerts at any time
- Keep a donation history, with reminders and badges
- Register for donation camps

**For the team**

- Review donors, requests and reports
- See charts of donors, requests and response times
- Change the donation and matching rules without touching code
- Check a log of sensitive staff actions

There is also an assistant that answers common questions about donating. It uses a fixed set of written answers, and AI can be switched on as an option.

| On a phone                       | Admin dashboard                    |
| -------------------------------- | ---------------------------------- |
| ![Phone screens](docs/phone.png) | ![Admin dashboard](docs/admin.png) |

Screenshots use test data.

## Built with

| Part     | Technology                                                  | Hosted on |
| -------- | ----------------------------------------------------------- | --------- |
| Website  | Next.js, React, Leaflet, OpenStreetMap                      | Vercel    |
| API      | Python, FastAPI, SQLAlchemy                                 | Render    |
| Database | PostgreSQL                                                  | Neon      |
| Alerts   | Background worker, optional Redis, Brevo email and Web Push | Render    |

```mermaid
flowchart LR
  A[Browser] --> B[Next.js website]
  B --> C[FastAPI backend]
  C --> D[(PostgreSQL)]
  C --> E[Background worker]
  E --> D
  E --> F[In-app, email and browser alerts]
```

## Privacy and safety

- Phone numbers are never public. They are shared only after a donor agrees to help.
- Identity documents are encrypted. Only reviewers can open them, every view is logged, and they are deleted after the review period.
- Passwords are hashed with Argon2, and each role can open only its own pages.
- A donor is never alerted twice for the same request. The database enforces this.

## Run it on your computer

You need Python 3.13, Node.js 22 and a PostgreSQL database. Copy `backend/.env.example` to `backend/.env` and fill in the database address and admin login. These commands are for Windows:

```
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

In a second terminal:

```
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. The [deployment guide](DEPLOYMENT.md) covers hosting, email, browser alerts and tests.

## Project structure

```
backend/
  app/            API, matching, alerts and worker
  alembic/        Database migrations
  tests/          23 automated tests
frontend/
  app/            Pages
  components/     Shared parts and illustrations
render.yaml       Render setup
DEPLOYMENT.md     Hosting and setup guide
```

## Medical notice

Rokto CTG is not a hospital, blood bank or emergency service. It does not decide who can donate. Medical staff screen every donor, and the hospital must test and cross-match all blood before use. The donation gap and age limits in this project are placeholders until a qualified doctor confirms them. In an emergency, contact the hospital directly or call 999.

## Planned next

- SMS alerts
- Confirmed contact details for hospitals and blood banks
- Medical and legal review before public launch

## Author

Jannatul Ferdous
