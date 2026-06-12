# Resume Creator

Paste a job description, get a one-page tailored PDF resume in under a minute.

## How it works

1. The frontend sends the job description (and optionally your LaTeX template) to the FastAPI backend.
2. The backend calls Claude (via the Anthropic API) with a detailed 15-rule system prompt to produce a tailored LaTeX source.
3. The modified LaTeX is compiled to PDF using the [YtoTech LaTeX-on-HTTP](https://github.com/YtoTech/latex-on-http) cloud service.
4. The PDF is returned to the browser for preview and download.

## Project structure

```
ResumeCreator/
├── backend/
│   ├── main.py             # FastAPI app
│   ├── agent.py            # Claude API call + system prompt
│   ├── latex_compiler.py   # LaTeX-to-PDF via latex.ytotech.com
│   ├── requirements.txt
│   └── .env.example
├── public/                 # Static frontend (served by Vercel)
│   ├── index.html
│   ├── style.css
│   └── app.js
├── resume_template.tex     # Your master resume — replace with your own
├── render.yaml             # Render deployment config
└── vercel.json             # Vercel routing config
```

---

## Setup

### Step 1 — Replace the resume template

Open `resume_template.tex` and replace all placeholder content with your own:
- Name, contact details, links
- Experience entries (keep the LaTeX structure, just change the content)
- Projects (add/remove `% PROJECT:` blocks as needed)
- Publications and Achievements (comment them out entirely if you don't have any)

### Step 2 — Get an Anthropic API key

Sign up at [console.anthropic.com](https://console.anthropic.com) and create an API key.

### Step 3 — Run locally (optional)

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Edit .env: set ANTHROPIC_API_KEY and CORS_ORIGIN=*
uvicorn main:app --reload
```

Then open `public/index.html` in your browser.
In the Settings modal, enter `http://localhost:8000` as the backend URL.

### Step 4 — Deploy backend to Render

1. Push this repo to GitHub.
2. Go to [render.com](https://render.com) → New → Web Service → connect your repo.
3. Render will detect `render.yaml` automatically. Click **Apply**.
4. In the Render dashboard → Environment → add:
   - `ANTHROPIC_API_KEY` = your key
   - `CORS_ORIGIN` = your Vercel frontend URL (set this after Step 5)
5. Deploy. Note the service URL (e.g. `https://resume-creator-api.onrender.com`).

### Step 5 — Deploy frontend to Vercel

1. Go to [vercel.com](https://vercel.com) → New Project → import your repo.
2. No build command needed; Vercel will serve the `public/` directory via `vercel.json`.
3. Deploy. Note the URL (e.g. `https://resume-creator.vercel.app`).
4. Go back to Render and update `CORS_ORIGIN` to your Vercel URL, then redeploy.

### Step 6 — Configure the frontend

Open your Vercel URL → click the gear icon → enter your Render backend URL → Save.

---

## Configuration

| Environment variable | Default | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | required | Your Anthropic API key |
| `CORS_ORIGIN` | `*` | Frontend URL for CORS (set to your Vercel URL in production) |
| `CLAUDE_MODEL` | `claude-sonnet-4-6` | Model used for tailoring. Use `claude-opus-4-8` for higher quality. |
| `TEMPLATE_PATH` | `../resume_template.tex` | Path to your LaTeX template, relative to `backend/` |

---

## Updating your resume template

After deploying, you can update the stored template without redeploying:

1. Open the frontend → click **+ Override LaTeX Template**.
2. Edit the content or paste a new `.tex` file.
3. Click **Save to Server** — this calls `PUT /template` on the backend.

Alternatively, edit `resume_template.tex` directly in the repo and redeploy Render.

---

## Agent rules (summary)

The Claude agent follows these rules on every generation:

- Extracts ATS keywords, required skills, and seniority signals from the job description.
- Comments out irrelevant projects, publications, and achievements using `%`.
- Rewrites the summary to mirror the target role.
- Rewrites every bullet as Action Verb + Context + Quantifiable Result.
- Weaves job-description keywords naturally into bullets and the skills section.
- Caps bullets at 3 per experience entry, 2-3 per project.
- Trims aggressively to fit on one page.
- Never uses: spearheaded, leveraged, synergies, passionate about, results-driven, or em dashes.
- Keeps all hyperlinks intact.
