# Deployment and setup guide

How to put Rokto CTG online and run it on your own computer. For an overview, see the [README](README.md).

- `frontend/` is the website (Next.js), hosted on **Vercel**
- `backend/` is the API, matching and alerts (FastAPI), hosted on **Render**
- The database is PostgreSQL, hosted on **Neon**

Why Neon: Render allows one free database per account and deletes it after about 30 days unless you pay. Neon's free database stays.

## Put it online

You need free accounts on GitHub, Neon, Render and Vercel. Do the steps in this order.

### 1. GitHub
1. Create a new **private** repository called `rokto-ctg`.
2. Unzip the project and open the `rokto-ctg` folder in VS Code.
3. Open Terminal > New Terminal and run these, with your own GitHub name:
   ```
   git init
   git add .
   git commit -m "Rokto CTG"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/rokto-ctg.git
   git push -u origin main
   ```

### 2. Neon (database)
1. Create a project called `rokto-ctg`. Choose the Singapore region.
2. Press **Connect** and copy the connection string. It starts with `postgresql://`. Treat it like a password.

### 3. Render (backend)
1. Choose **New > Blueprint** and pick the `rokto-ctg` repository.
2. Fill in what Render asks for:
   - `DATABASE_URL`: the Neon connection string
   - `ADMIN_EMAIL`: your email
   - `ADMIN_PASSWORD`: a new password of at least 10 characters
   - `FRONTEND_URL`: type `https://rokto-ctg.vercel.app` for now; you fix it in step 5
3. Press **Apply** and wait until it says **Live**.
4. Copy the address at the top, such as `https://rokto-ctg-api.onrender.com`. Open it with `/api/ready` on the end. You should see `{"ok":true}`.

### 4. Vercel (website)
1. Choose **Add New > Project** and import the same repository.
2. Set **Root Directory** to `frontend`. This step is easy to miss.
3. Under **Environment Variables**, add `BACKEND_URL` with your Render address (no `/` at the end).
4. Press **Deploy**, then open your new website.

### 5. Connect them
In Render, open the service > **Environment**, change `FRONTEND_URL` to your real Vercel address and save. Alert emails use it for their links.

### If the Vercel site doesn't open on your internet
Some connections have trouble reaching `vercel.app`. You can host the website on Render too: **New > Web Service**, same repository, Root Directory `frontend`, Build Command `npm ci && npm run build`, Start Command `npm start`, and the variable `BACKEND_URL`.

## First things to do as admin

1. Log in with your admin email and open **Admin**.
2. **Policy**: ask a qualified doctor to confirm the days between donations and the age limits, then enter their name. The starting values (120 days, age 18 to 60) are placeholders, not medical advice.
3. **Hospitals**: three names are ready but hidden. Call each one, then add the confirmed phone and address.
4. **Users**: give helpers the Verifier role, and blood donation groups the Organizer role.

Requests wait for a person to approve them, so someone must watch the queue. Turn on alerts for staff (below).

## Optional extras (Render > Environment)

| What | How |
| --- | --- |
| Email alerts and password reset | Make a free account at brevo.com, verify a sender email, create an API key. Add `BREVO_API_KEY` and `EMAIL_FROM` (the verified email). |
| Browser alerts | Run `python -m app.make_keys` in `backend` on your computer. Add both lines, plus `VAPID_SUBJECT` as `mailto:your@email`. Each person then turns alerts on in Settings. |
| Smarter assistant | Add `ANTHROPIC_API_KEY`. This costs money per question. Without it, the assistant uses the approved answers in `backend/app/knowledge.json`. |
| Redis queue | Add `REDIS_URL`. Without it, jobs run in a built-in queue backed by the database. |

## Before real people depend on it

- **Free Render services sleep after 15 minutes without visitors.** The next visit takes about a minute, and alerts and reminders wait until then. For real emergencies, use a paid Render service that stays awake.
- Have a doctor review the policy and the assistant's answers, and have someone check the privacy notice and terms against Bangladeshi law.
- Keep a copy of `DOCUMENT_KEY`. Without it, uploaded documents can't be opened.
- Check Neon's backup options before storing real data.
- SMS is not included, because it needs a paid Bangladeshi SMS provider.

## Run it on your own computer (Windows)

Install Python 3.13 and Node.js 22. Copy `backend/.env.example` to `backend/.env` and fill in `DATABASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Use a second Neon project for this, not your live one.

Terminal 1:
```
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```
Terminal 2:
```
cd frontend
npm install
npm run dev
```
Open http://localhost:3000.

## Run the tests

They need an empty PostgreSQL database and **erase everything in it**, so never use your real one.
```
cd backend
pip install -r requirements-dev.txt
set TEST_DATABASE_URL=postgresql://...your-test-database...
pytest
```

## Where things are

| To change | Open |
| --- | --- |
| Home page | `frontend/app/page.jsx` |
| Colours and sizes | `frontend/app/globals.css` |
| Illustrations | `frontend/components/art.jsx` |
| Who gets alerts | `backend/app/matching.py` |
| Assistant answers | `backend/app/knowledge.json` |
| Areas list | `backend/app/seed.py` |

In the website code, every text is written as `t("English", "বাংলা")`, side by side.
