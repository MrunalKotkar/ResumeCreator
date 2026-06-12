import base64
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agent import optimize_resume
from latex_compiler import compile_latex_to_pdf

load_dotenv()

app = FastAPI(title="Resume Creator API", version="1.0.0")

cors_origin = os.getenv("CORS_ORIGIN", "*")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[cors_origin] if cors_origin != "*" else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Resolve template path relative to this file so it works from any working directory.
_here = Path(__file__).parent
TEMPLATE_PATH = (_here / Path(os.getenv("TEMPLATE_PATH", "../resume_template.tex"))).resolve()


class GenerateRequest(BaseModel):
    job_description: str
    latex_template: str | None = None


class TemplateBody(BaseModel):
    content: str


@app.post("/generate")
async def generate_resume(request: GenerateRequest):
    if not request.job_description.strip():
        raise HTTPException(status_code=400, detail="Job description cannot be empty.")

    if request.latex_template and request.latex_template.strip():
        latex_source = request.latex_template
    elif TEMPLATE_PATH.exists():
        latex_source = TEMPLATE_PATH.read_text(encoding="utf-8")
    else:
        raise HTTPException(
            status_code=404,
            detail=(
                "No resume template found on the server. "
                "Either paste your LaTeX template in the UI or set TEMPLATE_PATH."
            ),
        )

    try:
        optimized_latex = await optimize_resume(request.job_description, latex_source)
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent error: {e}")

    try:
        pdf_bytes = await compile_latex_to_pdf(optimized_latex)
    except RuntimeError as e:
        # Return the LaTeX even when compilation fails so the user can debug.
        raise HTTPException(
            status_code=422,
            detail={"message": str(e), "latex": optimized_latex},
        )

    return {
        "pdf": base64.b64encode(pdf_bytes).decode("utf-8"),
        "latex": optimized_latex,
    }


@app.get("/template")
async def get_template():
    if not TEMPLATE_PATH.exists():
        raise HTTPException(status_code=404, detail="No template found on the server.")
    return {"content": TEMPLATE_PATH.read_text(encoding="utf-8")}


@app.put("/template")
async def update_template(body: TemplateBody):
    if not body.content.strip():
        raise HTTPException(status_code=400, detail="Template content cannot be empty.")
    TEMPLATE_PATH.write_text(body.content, encoding="utf-8")
    return {"status": "saved"}


@app.get("/health")
async def health():
    return {"status": "ok"}
