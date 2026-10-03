import subprocess
import os
from PIL import Image, ImageChops

REPO_ROOT = r'd:\Aegis SCM'
VENDOR_MERMAID = os.path.join(REPO_ROOT, 'scripts', 'vendor', 'mermaid.min.js')
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

with open(VENDOR_MERMAID, 'r', encoding='utf-8') as f:
    mermaid_js = f.read()

html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {{
    background: #ffffff;
    margin: 0;
    padding: 40px;
    font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif;
  }}
  .mermaid svg {{
    max-width: none !important;
    width: auto !important;
    height: auto !important;
  }}
</style>
<script>{mermaid_js}</script>
</head>
<body>
<div class="mermaid">
graph LR
    A[SecOps Engineer] --> B[API Gateway :8081]
    B --> C[Asset Service :3001]
    B --> D[Policy Service :3002]
    B --> E[Finding Service :3006]
</div>
<script>
  mermaid.initialize({{
    startOnLoad: false,
    flowchart: {{ useMaxWidth: false, htmlLabels: true }},
    theme: 'neutral',
    themeVariables: {{
      fontSize: '20px'
    }}
  }});
  mermaid.run();
</script>
</body>
</html>"""

out_html = os.path.join(REPO_ROOT, 'test_render.html')
out_png = os.path.join(REPO_ROOT, 'test_render.png')

with open(out_html, 'w', encoding='utf-8') as f:
    f.write(html)

subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--force-device-scale-factor=2.5', f'--screenshot={out_png}', '--window-size=3000,1200', out_html], check=True)

im = Image.open(out_png).convert('RGB')
bg = Image.new('RGB', im.size, (255, 255, 255))
diff = ImageChops.difference(im, bg)
bbox = diff.getbbox()
if bbox:
    cropped = im.crop(bbox)
    cropped.save(out_png)
    print("Cropped dimensions:", cropped.size)
else:
    print("Full size:", im.size)
