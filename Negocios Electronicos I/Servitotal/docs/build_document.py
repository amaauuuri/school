from pathlib import Path
import markdown

base = Path(__file__).resolve().parent

css = """
@page { size: A4; margin: 2cm 1.8cm; }
* { box-sizing: border-box; }
body {
  font-family: "DejaVu Sans", Arial, sans-serif;
  font-size: 10.5pt;
  line-height: 1.5;
  color: #1f2937;
  margin: 0;
  padding: 0 1.8cm;
}
h1, h2, h3, h4 { color: #9a3412; page-break-after: avoid; }
h1 { font-size: 20pt; border-bottom: 3px solid #e85d04; padding-bottom: 6px; margin-top: 22px; }
h2 { font-size: 14.5pt; margin-top: 18px; }
h3 { font-size: 12pt; margin-top: 14px; }
p { margin: 6px 0; text-align: justify; }
ul, ol { margin: 6px 0 10px 22px; }
li { margin: 3px 0; }
table {
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0 14px;
  font-size: 8.4pt;
  page-break-inside: auto;
}
th, td { border: 1px solid #cbd5e1; padding: 3px 5px; vertical-align: top; text-align: left; overflow-wrap: break-word; }
tr { page-break-inside: avoid; }
th { background: #fff1e6; color: #7c2d12; text-align: left; }
tr:nth-child(even) td { background: #f8fafc; }
code {
  font-family: "DejaVu Sans Mono", Consolas, monospace;
  background: #f1f5f9;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 9pt;
}
pre {
  background: #0f172a;
  color: #e2e8f0;
  padding: 10px 12px;
  border-radius: 6px;
  overflow-x: auto;
  font-size: 8.6pt;
  line-height: 1.35;
  page-break-inside: avoid;
}
pre code { background: transparent; color: inherit; padding: 0; }
blockquote {
  margin: 8px 0;
  padding: 8px 12px;
  border-left: 4px solid #e85d04;
  background: #fff7ed;
  color: #7c2d12;
}
.pb { page-break-before: always; break-before: page; margin: 0; padding: 0; font-size: 1px; line-height: 1px; }
.page-break { display: none; }
.cover { text-align: center; padding-top: 60px; }
.cover-brand { font-size: 13pt; letter-spacing: 6px; color: #e85d04; font-weight: bold; }
.cover-title { font-size: 26pt; color: #7c2d12; border: none; margin: 18px 0 8px; }
.cover-subtitle { font-size: 14pt; color: #334155; border: none; margin: 0 0 28px; }
.cover-course { font-size: 12pt; font-weight: bold; color: #9a3412; margin: 18px 0 4px; }
.cover-institution { font-size: 11pt; color: #334155; margin: 0 0 30px; }
.cover-meta { margin-top: 24px; font-size: 10.5pt; color: #334155; line-height: 1.8; }
.cover-meta p { margin: 2px 0; text-align: center; overflow-wrap: anywhere; }
.doc-footer { margin-top: 30px; text-align: center; font-size: 9pt; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 8px; }
"""


def build(md_name: str, title: str) -> None:
    md_path = base / md_name
    html_path = md_path.with_suffix(".html")

    text = md_path.read_text(encoding="utf-8")
    html_body = markdown.markdown(
        text,
        extensions=["tables", "fenced_code", "sane_lists"],
    )

    # LibreOffice ignora page-break en <div>. Solo se separa la portada del contenido.
    html_body = html_body.replace('<div class="page-break"></div>', "")
    html_body = html_body.replace('<h1>', '<p class="pb">&nbsp;</p>\n<h1>', 1)

    html = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>{title}</title>
<style>{css}</style>
</head>
<body>
{html_body}
</body>
</html>
"""

    html_path.write_text(html, encoding="utf-8")
    print(f"HTML generado: {html_path} ({len(html)} chars)")


build(
    "Proyecto_Final_NE2_Documentacion.md",
    "Servitotal + AureusERP - Documentación del proyecto final",
)
build(
    "Justificacion_Cambio_ERP.md",
    "Justificación del cambio de ERP - Servitotal",
)
