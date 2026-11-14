# GATE 2027 Planner (Vercel-ready)

## Folders
- `public/`        website (served by Vercel as static files)
- `api/index.py`   Vercel entry point (just imports the FastAPI app)
- `planner_api/`   FastAPI code (routes, models, login, reminders)
- `vercel.json`    sends /api/* to the FastAPI function
- `requirements.txt`

## Run locally (optional)
    python -m venv venv
    venv\Scripts\activate
    pip install -r requirements.txt
    python -m uvicorn planner_api.main:app --reload
Open http://127.0.0.1:8000. Data goes to gate.db. No password locally unless you set APP_PASSWORD.

## Deploy on Vercel + Neon
1. Neon (neon.tech): create a project, copy the connection string (prefer the "pooled" one).
2. GitHub: push this folder as a private repo (api/, planner_api/, public/ at the top level).
3. Vercel (vercel.com): Add New > Project > import the repo. Framework Preset: Other.
   Leave build/output settings empty. Add environment variables:
     DATABASE_URL    the Neon connection string
     APP_PASSWORD    the password you will type to log in
     SESSION_SECRET  any long random text
     CRON_SECRET     any long random text (for reminders, step 5)
     APP_TIMEZONE    Asia/Kolkata   (optional, this is the default)
   Deploy.
4. Open the Vercel link on your phone, log in, then Chrome menu > Add to Home screen.
5. Reminders when the app is closed: in the app go to Settings > Enable notifications, then
   Enable background push. Then create a free job on cron-job.org that calls
     https://YOUR-APP.vercel.app/api/push/tick?key=YOUR_CRON_SECRET
   every 1 minute (GET).
