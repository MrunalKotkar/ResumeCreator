import httpx

# YtoTech latex-on-http: https://github.com/YtoTech/latex-on-http
LATEX_API_URL = "https://latex.ytotech.com/builds/sync"


async def compile_latex_to_pdf(latex_source: str) -> bytes:
    """Send LaTeX source to the YtoTech cloud compiler and return PDF bytes."""
    payload = {
        "compiler": "pdflatex",
        "resources": [
            {
                "main": True,
                "content": latex_source,
            }
        ],
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        response = await client.post(LATEX_API_URL, json=payload)

    if response.status_code not in (200, 201):
        # Surface the compilation error to the caller so the UI can show it.
        error_text = response.text[:1000]
        raise RuntimeError(
            f"LaTeX compilation failed (HTTP {response.status_code}): {error_text}"
        )

    return response.content
