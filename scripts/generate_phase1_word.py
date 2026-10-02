"""
AEGIS SCM — Publication-Grade Phase 1 Word Document Generator (.docx)

Generates an industry-standard, publication-quality Microsoft Word document
from docs/AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.md with:
- Formal Executive Cover Page with badges, metadata grid, and executive abstract
- Structured Table of Contents with section mapping
- Embedded high-resolution diagrams:
    * Figure 1.1: Interactive Operator Interface Architecture & JIT Elevation Flow (aegis-phase1-cli-flow.jpg)
    * Figure 1.2: Microservice Control Plane & Distributed Target Plane (mermaid_actual_1.png)
    * Figure 2.1: 4-Stage Operational Lifecycle State Machine (mermaid_actual_2.png)
    * Figure 6.1: Distributed Microservices Cluster & Inspection Pipeline (scm-microservices-topology.jpg)
- Specialized Terminal Cards (Target Configuration Snapshot, Access Denied Banner, 5-Stage Scan, Test Suite Output)
- Formatted tables with corporate navy headers, alternating row shading, and PASS badges
- Dynamic headers, footers, and page numbers (PAGE of NUMPAGES)
"""

import os
import shutil
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn

REPO_ROOT = r'd:\Aegis SCM'
DOCS_DIR = os.path.join(REPO_ROOT, 'docs')
DIAGRAMS_DIR = os.path.join(DOCS_DIR, 'diagrams')
OUTPUT_DOCX = os.path.join(DOCS_DIR, 'AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.docx')
DOWNLOADS_DOCX = r'C:\Users\npati\Downloads\AEGIS_SCM_Phase1a_1b_1c_Technical_Documentation.docx'

print("=============================================================")
print("AEGIS SCM Phase 1 Technical Report — Word Document Generator")
print("=============================================================")

# Color Palette Constants
HEX_NAVY = "0F172A"       # Primary Title & Table Header
HEX_BLUE = "0284C7"       # Accent Blue & Subtitles
HEX_SKY = "E0F2FE"        # Light Sky Shading
HEX_DARK_BG = "090D16"    # Terminal Background
HEX_TERMINAL_TXT = "38BDF8" # Terminal Cyan Text
HEX_GREEN = "16A34A"      # Success Green
HEX_GREEN_BG = "F0FDF4"   # Success Light Shading
HEX_RED = "DC2626"        # Alert Red
HEX_RED_BG = "FEF2F2"     # Alert Light Shading
HEX_GRAY_BORDER = "CBD5E1"# Border Gray
HEX_GRAY_BG = "F8FAFC"    # Alternate Row Shading
HEX_TEXT_MUTED = "64748B" # Muted Subtitle Text

RGB_NAVY = RGBColor(15, 23, 42)
RGB_BLUE = RGBColor(2, 132, 199)
RGB_DARK = RGBColor(30, 41, 59)
RGB_MUTED = RGBColor(100, 116, 139)
RGB_GREEN = RGBColor(22, 163, 74)
RGB_RED = RGBColor(220, 38, 38)
RGB_WHITE = RGBColor(255, 255, 255)

doc = docx.Document()

# Configure Page Geometry (A4: 8.27 x 11.69 inches)
section = doc.sections[0]
section.page_width = Inches(8.27)
section.page_height = Inches(11.69)
section.top_margin = Inches(0.75)
section.bottom_margin = Inches(0.75)
section.left_margin = Inches(0.75)
section.right_margin = Inches(0.75)

# XML Formatting Helper Functions
def set_cell_background(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=120, bottom=120, left=160, right=160):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(f'''
        <w:tcMar {nsdecls("w")}>
            <w:top w:w="{top}" w:type="dxa"/>
            <w:bottom w:w="{bottom}" w:type="dxa"/>
            <w:left w:w="{left}" w:type="dxa"/>
            <w:right w:w="{right}" w:type="dxa"/>
        </w:tcMar>
    ''')
    tcPr.append(tcMar)

def set_cell_borders(cell, top=None, bottom=None, left=None, right=None):
    tcPr = cell._tc.get_or_add_tcPr()
    borders_xml = f'<w:tcBorders {nsdecls("w")}>'
    for side, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        if val:
            borders_xml += f'<w:{side} w:val="{val.get("val","single")}" w:sz="{val.get("sz","4")}" w:space="0" w:color="{val.get("color","CBD5E1")}"/>'
        else:
            borders_xml += f'<w:{side} w:val="none"/>'
    borders_xml += '</w:tcBorders>'
    tcPr.append(parse_xml(borders_xml))

def set_table_borders(table, color="CBD5E1", sz="4"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideV w:val="none"/>
            <w:left w:val="none"/>
            <w:right w:val="none"/>
        </w:tblBorders>
    ''')
    tblPr.append(borders)

def make_row_header(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))

def prevent_row_split(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))

def add_callout_box(doc, text_list, border_color="0284C7", fill_color="F0F9FF"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    set_cell_background(cell, fill_color)
    set_cell_margins(cell, top=140, bottom=140, left=200, right=200)
    set_cell_borders(cell, left={"val": "single", "sz": "24", "color": border_color})
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    for item in text_list:
        if isinstance(item, tuple):
            text, bold, italic, color, size = item
            run = p.add_run(text)
            run.font.name = "Calibri"
            run.font.size = Pt(size)
            run.font.bold = bold
            run.font.italic = italic
            run.font.color.rgb = color
        elif isinstance(item, str):
            run = p.add_run(item)
            run.font.name = "Calibri"
            run.font.size = Pt(9.5)
            run.font.color.rgb = RGB_DARK
    
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(6)

def add_terminal_card(doc, title, code_text, is_violation=False):
    tbl = doc.add_table(rows=2, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    
    # Header row
    cell_h = tbl.cell(0, 0)
    set_cell_background(cell_h, "450A0A" if is_violation else "0F172A")
    set_cell_margins(cell_h, top=80, bottom=80, left=140, right=140)
    p_h = cell_h.paragraphs[0]
    p_h.paragraph_format.space_before = Pt(0)
    p_h.paragraph_format.space_after = Pt(0)
    dot_run = p_h.add_run("● ● ●   " if not is_violation else "🛑   ")
    dot_run.font.name = "Consolas"
    dot_run.font.size = Pt(8)
    dot_run.font.color.rgb = RGBColor(239, 68, 68) if not is_violation else RGBColor(254, 202, 202)
    
    t_run = p_h.add_run(title)
    t_run.font.name = "Consolas" if not is_violation else "Calibri"
    t_run.font.size = Pt(8.5)
    t_run.font.bold = True
    t_run.font.color.rgb = RGBColor(241, 245, 249)
    
    # Code body row
    cell_b = tbl.cell(1, 0)
    set_cell_background(cell_b, "110505" if is_violation else "090D16")
    set_cell_margins(cell_b, top=120, bottom=120, left=140, right=140)
    p_b = cell_b.paragraphs[0]
    p_b.paragraph_format.space_before = Pt(0)
    p_b.paragraph_format.space_after = Pt(0)
    p_b.paragraph_format.line_spacing = 1.05
    c_run = p_b.add_run(code_text)
    c_run.font.name = "Consolas"
    c_run.font.size = Pt(8)
    c_run.font.color.rgb = RGBColor(252, 165, 165) if is_violation else RGBColor(56, 189, 248)
    
    # Outer borders
    border_col = "DC2626" if is_violation else "1E293B"
    set_cell_borders(cell_h, top={"val": "single", "sz": "8", "color": border_col},
                             left={"val": "single", "sz": "8", "color": border_col},
                             right={"val": "single", "sz": "8", "color": border_col})
    set_cell_borders(cell_b, bottom={"val": "single", "sz": "8", "color": border_col},
                             left={"val": "single", "sz": "8", "color": border_col},
                             right={"val": "single", "sz": "8", "color": border_col})
    
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(8)

def add_figure_card(doc, fig_number, fig_title, img_path, caption_text, width_inches=6.0):
    if not os.path.exists(img_path):
        print(f"Warning: Figure image not found: {img_path}")
        return
    
    tbl = doc.add_table(rows=3, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    
    # Row 0: Figure Header
    cell_h = tbl.cell(0, 0)
    set_cell_background(cell_h, "0F172A")
    set_cell_margins(cell_h, top=80, bottom=80, left=140, right=140)
    p_h = cell_h.paragraphs[0]
    p_h.paragraph_format.space_before = Pt(0)
    p_h.paragraph_format.space_after = Pt(0)
    tag_run = p_h.add_run(f" {fig_number} ")
    tag_run.font.name = "Calibri"
    tag_run.font.size = Pt(8)
    tag_run.font.bold = True
    tag_run.font.color.rgb = RGB_WHITE
    
    title_run = p_h.add_run(f"  {fig_title}")
    title_run.font.name = "Calibri"
    title_run.font.size = Pt(9)
    title_run.font.bold = True
    title_run.font.color.rgb = RGBColor(241, 245, 249)
    
    # Row 1: Image
    cell_img = tbl.cell(1, 0)
    set_cell_background(cell_img, "0B0F19")
    set_cell_margins(cell_img, top=100, bottom=100, left=100, right=100)
    p_img = cell_img.paragraphs[0]
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(0)
    p_img.paragraph_format.space_after = Pt(0)
    run_img = p_img.add_run()
    run_img.add_picture(img_path, width=Inches(width_inches))
    
    # Row 2: Caption
    cell_cap = tbl.cell(2, 0)
    set_cell_background(cell_cap, "F8FAFC")
    set_cell_margins(cell_cap, top=80, bottom=80, left=140, right=140)
    p_cap = cell_cap.paragraphs[0]
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after = Pt(0)
    p_cap.paragraph_format.line_spacing = 1.15
    cap_bold = p_cap.add_run(f"{fig_number}: ")
    cap_bold.font.name = "Calibri"
    cap_bold.font.size = Pt(8.5)
    cap_bold.font.bold = True
    cap_bold.font.color.rgb = RGB_NAVY
    cap_text = p_cap.add_run(caption_text)
    cap_text.font.name = "Calibri"
    cap_text.font.size = Pt(8.5)
    cap_text.font.color.rgb = RGB_MUTED
    
    # Card borders
    set_cell_borders(cell_h, top={"val": "single", "sz": "6", "color": "0284C7"},
                             left={"val": "single", "sz": "4", "color": "CBD5E1"},
                             right={"val": "single", "sz": "4", "color": "CBD5E1"})
    set_cell_borders(cell_img, left={"val": "single", "sz": "4", "color": "CBD5E1"},
                               right={"val": "single", "sz": "4", "color": "CBD5E1"})
    set_cell_borders(cell_cap, bottom={"val": "single", "sz": "6", "color": "CBD5E1"},
                               left={"val": "single", "sz": "4", "color": "CBD5E1"},
                               right={"val": "single", "sz": "4", "color": "CBD5E1"})
    
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(8)

def add_heading_1(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(20)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(16)
    run.font.bold = True
    run.font.color.rgb = RGB_NAVY
    return p

def add_heading_2(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(12.5)
    run.font.bold = True
    run.font.color.rgb = RGB_BLUE
    return p

def add_heading_3(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(10.5)
    run.font.bold = True
    run.font.color.rgb = RGB_DARK
    return p

def add_body_p(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.18
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(10)
    run.font.color.rgb = RGB_DARK
    return p

def add_bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        r_pre = p.add_run(bold_prefix)
        r_pre.font.name = "Calibri"
        r_pre.font.size = Pt(10)
        r_pre.font.bold = True
        r_pre.font.color.rgb = RGB_NAVY
    run = p.add_run(text)
    run.font.name = "Calibri"
    run.font.size = Pt(10)
    run.font.color.rgb = RGB_DARK
    return p

# =====================================================================
# COVER PAGE (PAGE 1)
# =====================================================================
print("Generating Executive Cover Page...")
section.different_first_page_header_footer = True

# Top Ribbon
p_ribbon = doc.add_paragraph()
p_ribbon.paragraph_format.space_before = Pt(10)
p_ribbon.paragraph_format.space_after = Pt(16)
r_brand = p_ribbon.add_run("■  AEGIS SCM ENTERPRISE SPECIFICATION")
r_brand.font.name = "Calibri"
r_brand.font.size = Pt(11)
r_brand.font.bold = True
r_brand.font.color.rgb = RGB_NAVY

r_class = p_ribbon.add_run("                    CONFIDENTIAL · ENGINEERING DELIVERABLE")
r_class.font.name = "Calibri"
r_class.font.size = Pt(8.5)
r_class.font.bold = True
r_class.font.color.rgb = RGB_BLUE

# Title & Subtitle
p_title = doc.add_paragraph()
p_title.paragraph_format.space_before = Pt(8)
p_title.paragraph_format.space_after = Pt(4)
r_title1 = p_title.add_run("AEGIS SCM — ")
r_title1.font.name = "Calibri"
r_title1.font.size = Pt(26)
r_title1.font.bold = True
r_title1.font.color.rgb = RGB_NAVY
r_title2 = p_title.add_run("Phase 1 Technical Report")
r_title2.font.name = "Calibri"
r_title2.font.size = Pt(26)
r_title2.font.bold = True
r_title2.font.color.rgb = RGB_BLUE

p_sub = doc.add_paragraph()
p_sub.paragraph_format.space_before = Pt(0)
p_sub.paragraph_format.space_after = Pt(14)
r_sub = p_sub.add_run("Fleet Discovery, Remote Connectivity, Security Perimeter & JIT Privilege Elevation")
r_sub.font.name = "Calibri"
r_sub.font.size = Pt(13)
r_sub.font.color.rgb = RGB_MUTED

# Badges Ribbon Table
t_badge = doc.add_table(rows=1, cols=4)
t_badge.alignment = WD_TABLE_ALIGNMENT.CENTER
badges = [
    ("PHASE 1 SPECIFICATION", "0F172A", "38BDF8"),
    ("128/128 TESTS PASS", "14532D", "4ADE80"),
    ("ZERO-MUTATION PERIMETER", "7F1D1D", "FCA5A5"),
    ("JIT PRIVILEGE ELEVATION", "0369A1", "BAE6FD")
]
for i, (b_text, bg, fg) in enumerate(badges):
    cell = t_badge.cell(0, i)
    set_cell_background(cell, bg)
    set_cell_margins(cell, top=60, bottom=60, left=80, right=80)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(b_text)
    r.font.name = "Calibri"
    r.font.size = Pt(7.5)
    r.font.bold = True
    r.font.color.rgb = RGBColor(int(fg[:2], 16), int(fg[2:4], 16), int(fg[4:], 16))

spacer = doc.add_paragraph()
spacer.paragraph_format.space_before = Pt(8)
spacer.paragraph_format.space_after = Pt(4)

# Corporate Metadata Grid Table (4 rows x 2 cols)
t_meta = doc.add_table(rows=4, cols=2)
t_meta.alignment = WD_TABLE_ALIGNMENT.CENTER
meta_data = [
    [("DOCUMENT ID", "AEGIS-TR-2026-PHASE1-v1.3"), ("VERIFICATION ATTESTATION", "128 / 128 Passed (21 Test Suites)")],
    [("COMPONENT SCOPE", "@aegis/cli (backend/apps/aegis-cli)"), ("TARGET PLATFORM", "Aegis SCM Microservices Fabric")],
    [("CLASSIFICATION", "Engineering Architecture Deliverable"), ("CRYPTOGRAPHIC INVARIANT", "SHA-256 Ledger & Rule 5 Memory Zeroing")],
    [("TARGET ENVIRONMENTS", "Linux, Windows, PostgreSQL, K8s"), ("COMPLIANCE BASELINES", "CIS v8, NIST SP 800-53, PCI-DSS 4.0")]
]

for r_idx, row in enumerate(meta_data):
    for c_idx, (label, val) in enumerate(row):
        cell = t_meta.cell(r_idx, c_idx)
        is_highlight = ("128" in val)
        set_cell_background(cell, HEX_GREEN_BG if is_highlight else HEX_GRAY_BG)
        set_cell_margins(cell, top=80, bottom=80, left=120, right=120)
        set_cell_borders(cell, left={"val": "single", "sz": "16", "color": HEX_GREEN if is_highlight else HEX_BLUE},
                               top={"val": "single", "sz": "2", "color": "E2E8F0"},
                               bottom={"val": "single", "sz": "2", "color": "E2E8F0"},
                               right={"val": "single", "sz": "2", "color": "E2E8F0"})
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.1
        
        r_lbl = p.add_run(label + "\n")
        r_lbl.font.name = "Calibri"
        r_lbl.font.size = Pt(7.5)
        r_lbl.font.bold = True
        r_lbl.font.color.rgb = RGB_GREEN if is_highlight else RGB_MUTED
        
        r_val = p.add_run(val)
        r_val.font.name = "Calibri"
        r_val.font.size = Pt(9.5)
        r_val.font.bold = True
        r_val.font.color.rgb = RGB_NAVY

spacer = doc.add_paragraph()
spacer.paragraph_format.space_before = Pt(8)
spacer.paragraph_format.space_after = Pt(4)

# Executive Abstract Callout Card
add_callout_box(doc, [
    ("EXECUTIVE ARCHITECTURAL ABSTRACT\n", True, False, RGB_NAVY, 9.5),
    ("In Phase 1 of the Aegis SCM Operator Interface initiative, we designed, qualified, and delivered a production-grade interactive Command Line Interface (", False, False, RGB_DARK, 9.0),
    ("@aegis/cli", True, False, RGB_BLUE, 9.0),
    (") that provides SecOps engineers and compliance auditors with cryptographically attested access to remote fleet infrastructure. The architecture enforces a strict ", False, False, RGB_DARK, 9.0),
    ("Zero-Mutation Read-Only Invariant", True, False, RGB_RED, 9.0),
    (" (denying file creation/writes, permission/ACL modifications, file deletions, and unmanaged privilege escalation) while introducing a policy-governed ", False, False, RGB_DARK, 9.0),
    ("Just-In-Time (JIT) root elevation mechanism (Phase 1c)", True, False, RGB_NAVY, 9.0),
    (" backed by HashiCorp Vault ephemeral secrets, mandatory business justifications, and tamper-evident SHA-256 audit chaining.", False, False, RGB_DARK, 9.0)
], border_color=HEX_NAVY, fill_color=HEX_GRAY_BG)

# Cover Page Footer
p_c_footer = doc.add_paragraph()
p_c_footer.paragraph_format.space_before = Pt(14)
p_c_footer.paragraph_format.space_after = Pt(0)
r_f1 = p_c_footer.add_run("Aegis SCM Enterprise Engineering Division · Core Platform & SecOps Group\n")
r_f1.font.name = "Calibri"
r_f1.font.size = Pt(8)
r_f1.font.color.rgb = RGB_MUTED
r_f2 = p_c_footer.add_run("Tamper-evident SHA-256 hash-chained session integrity verified. · OCTOBER 2026")
r_f2.font.name = "Calibri"
r_f2.font.size = Pt(8)
r_f2.font.bold = True
r_f2.font.color.rgb = RGB_NAVY

# Break to Page 2
doc.add_page_break()

# =====================================================================
# TABLE OF CONTENTS (PAGE 2)
# =====================================================================
print("Generating Table of Contents Page...")
p_toc_t = doc.add_paragraph()
p_toc_t.paragraph_format.space_before = Pt(10)
p_toc_t.paragraph_format.space_after = Pt(2)
r_toc = p_toc_t.add_run("Table of Contents")
r_toc.font.name = "Calibri"
r_toc.font.size = Pt(18)
r_toc.font.bold = True
r_toc.font.color.rgb = RGB_NAVY

p_toc_sub = doc.add_paragraph()
p_toc_sub.paragraph_format.space_before = Pt(0)
p_toc_sub.paragraph_format.space_after = Pt(14)
r_toc_sub = p_toc_sub.add_run("AEGIS SCM Phase 1 Technical Specification & Qualification Report")
r_toc_sub.font.name = "Calibri"
r_toc_sub.font.size = Pt(8.5)
r_toc_sub.font.color.rgb = RGB_MUTED

# Structured TOC List Table
t_toc = doc.add_table(rows=0, cols=2)
t_toc.alignment = WD_TABLE_ALIGNMENT.CENTER

toc_entries = [
    ("Executive Summary", "3", True, 0),
    ("1. Architecture & System Topology", "4", True, 0),
    ("Figure 1.1: Interactive CLI Architecture & JIT Flow", "4", False, 1),
    ("Figure 1.2: Microservices Control Plane Topology & Operator Layer", "5", False, 1),
    ("2. End-to-End Operational Lifecycle (Phase 1a)", "6", True, 0),
    ("Figure 2.1: 4-Stage Operational Lifecycle State Machine", "6", False, 1),
    ("Stage 1: Fleet Discovery & Interactive Search", "6", False, 1),
    ("Stage 2: System Configuration & Security Posture Snapshot", "7", False, 1),
    ("Stage 3: Authorization Gate & Vault Handshake", "7", False, 1),
    ("Stage 4: Live Device Shell & SCM Workbench", "8", False, 1),
    ("3. Phase 1c: JIT Privilege Elevation Workflow", "9", True, 0),
    ("3.1 Mandatory Business Justification Gate", "9", False, 1),
    ("3.2 Three-Stage JIT Authorization and Credential Flow", "9", False, 1),
    ("3.3 Elevated Session State & Read-Only Telemetry", "10", False, 1),
    ("3.4 Demotion and Credential Destruction Protocols", "10", False, 1),
    ("3.5 Security Model Reconciliation & Invariant Synthesis", "11", False, 1),
    ("4. Terminal Stream & Transport Engineering (Phase 1b)", "12", True, 0),
    ("Windows Node.js Stream Buffering & Atomic Line Readers", "12", False, 1),
    ("Dual-Mode Transport Plane: Live SSH2 & Simulation Engine", "12", False, 1),
    ("5. Strict SCM Security Perimeter: The 4 Denied Rights", "13", True, 0),
    ("Rule 1: Denied File Mutations (FILE_WRITE)", "13", False, 1),
    ("Rule 2: Denied Permission & ACL Modifications (PERMISSION_MODIFY)", "14", False, 1),
    ("Rule 3: Denied Deletions & Unlinking (FILE_DELETE)", "14", False, 1),
    ("Rule 4: Denied Direct Root Login & Unmanaged Escalation", "14", False, 1),
    ("Incident Interception & Centralized Audit Ledger Emission", "15", False, 1),
    ("6. Microservices Inspection Pipeline Integration", "16", True, 0),
    ("Figure 6.1: Microservices Pipeline & Asynchronous Broker", "16", False, 1),
    ("5-Stage Assessment Execution Flow", "17", False, 1),
    ("Interactive SCM Commands Reference Table", "18", False, 1),
    ("7. Memory Zeroing & Cryptographic Hygiene Protocols", "19", True, 0),
    ("8. Verification, Test Suites & Qualification Matrix", "20", True, 0),
    ("12-Suite Invariant Matrix (128/128 Tests Passing)", "20", False, 1),
    ("9. Consistency Review & Documentation Corrections", "21", True, 0),
    ("Conclusion & Phase 1 Deliverables Sign-off", "21", True, 0),
]

for title, page, is_major, level in toc_entries:
    row = t_toc.add_row()
    prevent_row_split(row)
    c1, c2 = row.cells[0], row.cells[1]
    set_cell_margins(c1, top=40, bottom=40, left=40, right=40)
    set_cell_margins(c2, top=40, bottom=40, left=40, right=40)
    
    p1 = c1.paragraphs[0]
    p1.paragraph_format.space_before = Pt(0)
    p1.paragraph_format.space_after = Pt(0)
    indent_str = "    " * level
    r1 = p1.add_run(indent_str + title)
    r1.font.name = "Calibri"
    r1.font.size = Pt(9.5 if is_major else 8.5)
    r1.font.bold = is_major
    r1.font.color.rgb = RGB_NAVY if is_major else RGB_DARK
    
    p2 = c2.paragraphs[0]
    p2.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p2.paragraph_format.space_before = Pt(0)
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run(page)
    r2.font.name = "Consolas"
    r2.font.size = Pt(8.5)
    r2.font.color.rgb = RGB_MUTED

# Configure Header & Footer for Subsequent Pages
header = section.header
p_head = header.paragraphs[0]
p_head.alignment = WD_ALIGN_PARAGRAPH.LEFT
p_head.paragraph_format.space_before = Pt(0)
p_head.paragraph_format.space_after = Pt(0)
r_hl = p_head.add_run("AEGIS SCM — Phase 1 Technical Report")
r_hl.font.name = "Calibri"
r_hl.font.size = Pt(8)
r_hl.font.bold = True
r_hl.font.color.rgb = RGB_MUTED
r_hr = p_head.add_run("                    CONFIDENTIAL · ENGINEERING DELIVERABLE")
r_hr.font.name = "Calibri"
r_hr.font.size = Pt(8)
r_hr.font.bold = True
r_hr.font.color.rgb = RGB_BLUE

footer = section.footer
p_foot = footer.paragraphs[0]
p_foot.alignment = WD_ALIGN_PARAGRAPH.LEFT
p_foot.paragraph_format.space_before = Pt(0)
p_foot.paragraph_format.space_after = Pt(0)
r_fl = p_foot.add_run("Fleet Discovery, Remote Connectivity & JIT Privilege Elevation")
r_fl.font.name = "Calibri"
r_fl.font.size = Pt(8)
r_fl.font.color.rgb = RGB_MUTED
r_fr = p_foot.add_run("          ")

# Break to Page 3 (Body Start)
doc.add_page_break()

# =====================================================================
# EXECUTIVE SUMMARY (PAGE 3)
# =====================================================================
print("Generating Executive Summary...")
add_heading_1(doc, "Executive Summary")

add_body_p(doc, 
    "In Phase 1 of the Aegis SCM Operator Interface initiative, we designed and implemented a production-grade interactive Command Line Interface (@aegis/cli) that provides SecOps engineers and compliance auditors with seamless, cryptographically attested access to remote fleet infrastructure."
)

add_body_p(doc, "The primary technical objective was to replace cumbersome manual SSH procedures with a zero-trust, policy-governed interactive shell that enforces six core operational capabilities:")

add_bullet(doc, "across heterogeneous environments (Linux, Windows, DB, Kubernetes) via the centralized API Gateway.", "1. Discovers and categorizes fleet assets: ")
add_bullet(doc, "prior to connection establishment.", "2. Exposes real-time configuration snapshots and compliance posture: ")
add_bullet(doc, "through HashiCorp Vault abstractions with mandatory memory-zeroing protocols upon disconnect.", "3. Enforces ephemeral credential resolution: ")
add_bullet(doc, "(aegis@<hostname>:~$ ) while strictly guaranteeing a Zero-Mutation Read-Only Invariant by blocking file mutation, permission alteration, deletion, direct root login, and unmanaged privilege escalation.", "4. Secures interactive shell access: ")
add_bullet(doc, "through the managed elevate command, requiring a business justification, Policy Service approval, ephemeral Vault-backed root credentials, auditable activation, and explicit demotion via drop/session exit.", "5. Provides policy-controlled Just-In-Time (JIT) root elevation (Phase 1c): ")
add_bullet(doc, "(assessment-service, policy-service, finding-service, collector, audit-service) directly from the interactive workbench.", "6. Orchestrates automated microservices-driven SCM audits: ")

# Break to Section 1
doc.add_page_break()

# =====================================================================
# SECTION 1: ARCHITECTURE & SYSTEM TOPOLOGY
# =====================================================================
print("Generating Section 1: Architecture & Topology...")
add_heading_1(doc, "1. Architecture & System Topology")

add_body_p(doc, 
    "The CLI utility resides at backend/apps/aegis-cli and operates as an intelligent client interacting with the microservices control plane and the distributed target fleet."
)

# Figure 1.1: Phase 1 Flow & Architecture
fig1_path = os.path.join(DIAGRAMS_DIR, 'aegis-phase1-cli-flow.jpg')
add_figure_card(doc, "FIGURE 1.1", 
    "Aegis SCM Phase 1 Interactive Operator Interface Architecture, Security Perimeter & JIT Elevation Flow",
    fig1_path,
    "Architectural blueprint and execution sequence for the @aegis/cli operator interface. Demonstrates fleet discovery, credential resolution via HashiCorp Vault, interactive SCM workbench, the 4 Denied Rights perimeter, and the Phase 1c JIT root elevation lifecycle with demotion.",
    width_inches=5.8
)

add_body_p(doc, 
    "The client connects through the centralized API Gateway (port 8081) using correlation-tracked REST requests, communicating with the Asset Service, Policy Service, Assessment Service, Finding Service, and Audit Service. Ephemeral target connectivity is routed through the SSH transport layer, backed by HashiCorp Vault credential checkouts and tamper-evident SHA-256 ledger commits."
)

# Figure 1.2: Control Plane Topology
fig1_2_path = os.path.join(DIAGRAMS_DIR, 'aegis-control-plane-topology.png')
add_figure_card(doc, "FIGURE 1.2",
    "Aegis SCM Control Plane Microservice Topology and Distributed Target Plane",
    fig1_2_path,
    "Component interactions across Operator Layer, Control Plane Microservices, Data Storage (Vault / Audit DB), and Target Execution Plane.",
    width_inches=5.6
)

# Break to Section 2
doc.add_page_break()

# =====================================================================
# SECTION 2: END-TO-END OPERATIONAL LIFECYCLE (PHASE 1A)
# =====================================================================
print("Generating Section 2: Operational Lifecycle...")
add_heading_1(doc, "2. End-to-End Operational Lifecycle (Phase 1a)")

add_body_p(doc,
    "The tool implements a deterministic four-stage state machine that guides the user from initial discovery to active configuration inspection and compliance attestation."
)

# Figure 2.1: Lifecycle State Machine
fig2_1_path = os.path.join(DIAGRAMS_DIR, 'aegis-operational-lifecycle-statemachine.png')
add_figure_card(doc, "FIGURE 2.1",
    "Deterministic 4-Stage Operational Lifecycle and JIT Elevation State Machine",
    fig2_1_path,
    "State transitions from Fleet Discovery, Configuration Snapshot, Vault Resolution, Interactive SCM Workbench, Security Guardrail, and Memory Zeroing upon exit.",
    width_inches=5.6
)

add_heading_2(doc, "Stage 1: Fleet Discovery & Interactive Search")
add_bullet(doc, "backend/apps/aegis-cli/src/ui/selector.js & gatewayClient.js", "Implementation Files: ")
add_bullet(doc, "The CLI issues a non-blocking GET /api/v1/assets request to the API Gateway.", "1. Centralized Asset Query: ")
add_bullet(doc, "If the API Gateway is offline, it activates the fallback fleet registry (FALLBACK_ASSETS) providing instant deterministic access to local lab targets (aegis-lab-linux).", "2. Deterministic Fallback: ")
add_bullet(doc, "Displays a formatted ASCII table listing hostnames, IPs, ports, operating systems, environments (prod, staging, lab), criticality tiers (tier_1, tier_2), and compliance posture.", "3. Visual Grid: ")
add_bullet(doc, "Supports real-time text-based fuzzy filtering (e.g. typing linux, prod, or 10.0) and direct numeric selection.", "4. Real-time Filtering: ")

add_heading_2(doc, "Stage 2: System Configuration & Security Posture Snapshot")
add_bullet(doc, "backend/apps/aegis-cli/src/ui/formatter.js", "Implementation File: ")
add_bullet(doc, "Once selected, the CLI queries finding-service for active drift metrics (GET /api/v1/drift/:id) and security vulnerabilities (GET /api/v1/findings?assetId=:id).", "Technical Operation: ")

# Terminal Snapshot Card
snapshot_text = """══════════════════════════════════════════════════════════════════════════════
  AEGIS SCM — SYSTEM CONFIGURATION & SECURITY POSTURE SNAPSHOT
══════════════════════════════════════════════════════════════════════════════
  TARGET HOST:      aegis-lab-linux
  ENDPOINT:         127.0.0.1:2222 (Zone: lab-docker-net)
  PLATFORM / OS:    LINUX (Kernel 5.15.0-101-generic)
  ENVIRONMENT:      LAB | Criticality: TIER_2
  CREDENTIAL REF:   vault://linux/lab/ssh-key [VAULT ENFORCED]
  FLEET TAGS:       lab, ubuntu-18.04, sshd-target
──────────────────────────────────────────────────────────────────────────────
  ASSIGNED SECURITY BASELINE:
  Policy:           CIS Ubuntu Linux Benchmark v2.0
  Compliance Score: 78.5% (21 Pass, 2 Fail, 1 Drift)
  Drift Velocity:   +1.5% / week (Last Scan: 2026-10-01 19:30 UTC)
──────────────────────────────────────────────────────────────────────────────
  ACTIVE CONFIGURATION DRIFT & FINDINGS:
    • CIS-LNX-SSH-01: 'PermitRootLogin' is currently 'yes' (Expected: 'no')
    • CIS-LNX-PW-01:  'PASS_MIN_LEN' is currently '8' (Expected: >= '14')
    • CIS-LNX-SYS-03: 'fs.protected_symlinks' is currently '0' (Expected: '1')
══════════════════════════════════════════════════════════════════════════════"""

add_terminal_card(doc, "AEGIS SCM Fleet Inspector — Target Configuration Snapshot", snapshot_text)

add_heading_2(doc, "Stage 3: Authorization Gate & Vault Handshake")
add_bullet(doc, "backend/apps/aegis-cli/src/transport/vaultResolver.js", "Implementation File: ")
add_bullet(doc, "Prompts operator with confirmation: Connect to aegis-lab-linux (127.0.0.1:2222)? [Y/n]", "1. Operator Confirmation: ")
add_bullet(doc, "Resolves credential URI (vault://...) into ephemeral runtime authentication parameters.", "2. URI Resolution: ")
add_bullet(doc, "Rejects direct/bootstrap root login in the ordinary connection path (Rule 4, RFC 7807 403 Forbidden).", "3. Root Rejection: ")
add_bullet(doc, "Wraps ordinary session credentials within VaultResolver.withEphemeralCredentials() to guarantee memory erasure upon disconnect.", "4. Ephemeral Closure: ")

add_heading_2(doc, "Stage 4: Live Device Shell & SCM Workbench")
add_bullet(doc, "backend/apps/aegis-cli/src/workbench/scmWorkbench.js", "Implementation File: ")
add_bullet(doc, "Emits session start event SCM_OPERATOR_SESSION_STARTED to the centralized audit ledger.", "1. Session Start Event: ")
add_bullet(doc, "Displays connection banner highlighting active zero-mutation security boundaries.", "2. Boundary Banner: ")
add_bullet(doc, "Spawns interactive shell prompt: aegis@<hostname>:~$ ", "3. Shell Prompt: ")
add_bullet(doc, "Dispatches commands to SCM inspection suite or passes through safe, read-only system inspection commands (whoami, uname, ls, ps, cat, sysctl, etc.).", "4. Safe Dispatch: ")
add_bullet(doc, "Exposes managed privilege-lifecycle commands: elevate enters the Phase 1c workflow; drop returns active identity to aegis-audit.", "5. Privilege Lifecycle: ")

# Break to Section 3
doc.add_page_break()

# =====================================================================
# SECTION 3: PHASE 1C: JIT PRIVILEGE ELEVATION WORKFLOW
# =====================================================================
print("Generating Section 3: Phase 1c JIT Elevation...")
add_heading_1(doc, "3. Phase 1c: JIT Privilege Elevation Workflow")

add_body_p(doc,
    "Phase 1c adds a controlled exception path for deep read-only security inspection. It does NOT permit direct root SSH login and does NOT relax the Zero-Mutation invariant. The operator first establishes the normal least-privilege aegis-audit session, then requests JIT elevation through the explicit elevate workflow."
)

add_heading_2(doc, "3.1 Mandatory Business Justification Gate")
add_body_p(doc, "The operator invokes elevate from within the active workbench. A business reason is strictly mandatory; an empty response cancels the request immediately:")

term_elev_1 = """aegis@aegis-lab-linux:~$ elevate
Enter mandatory business justification for root elevation:
Elevation cancelled: Business justification is mandatory for JIT root access."""
add_terminal_card(doc, "Mandatory Business Justification Enforcement", term_elev_1)

add_body_p(doc, "A valid request carries the justification forward as elevation-session context, for example: Audit of /etc/shadow for CIS compliance.")

add_heading_2(doc, "3.2 Three-Stage JIT Authorization and Credential Flow")
add_bullet(doc, "the CLI queries Policy Service through the Gateway and receives a JIT SCM decision for the target asset/tier (APPROVED_JIT_SCM and elevation UUID).", "1. Policy Entitlement Verification: ")
add_bullet(doc, "the CLI resolves the privileged Vault secret associated with the existing session (e.g. linux/lab/ssh-key/root-elevation). The secret is runtime-only and belongs to the elevation lifecycle.", "2. Ephemeral Root Secret Checkout: ")
add_bullet(doc, "the already-established target session is upgraded into a privileged inspection context, materially different from opening a new unmanaged root SSH connection.", "3. Transport-Session Upgrade: ")

add_heading_2(doc, "3.3 Elevated Session State")
add_body_p(doc, "After successful approval, the workbench transitions visually to the privileged prompt root@<hostname>:~# :")

term_elev_state = """root@aegis-lab-linux:~# whoami
root
root@aegis-lab-linux:~# id
uid=0(root) gid=0(root) groups=0(root)"""
add_terminal_card(doc, "Elevated Inspection Shell State", term_elev_state)

add_bullet(doc, "root (UID 0, GID 0)", "Active Identity: ")
add_bullet(doc, "Approved by Policy Service for Tier 2 SCM JIT elevation", "Policy Gate: ")
add_bullet(doc, "SCM_ROOT_PRIVILEGE_ELEVATED committed to SHA-256 chained ledger", "Audit Event: ")
add_bullet(doc, "Permits restricted telemetry checks (/etc/shadow, /etc/sudoers, restricted audit logs)", "Deep Inspection: ")
add_bullet(doc, "Still active; file writes, deletes, permission changes, and unmanaged escalation remain blocked", "Zero-Mutation: ")

add_heading_2(doc, "3.4 Demotion and Credential Destruction Protocols")
add_body_p(doc, "The drop command (or session termination) returns the operator to the unprivileged aegis-audit identity. The JIT root credential material is cleared from memory buffer and closed with an audit event:")

term_drop = """root@aegis-lab-linux:~# drop
Privilege dropped. Active identity restored to aegis-audit.
Audit Event: SCM_ROOT_PRIVILEGE_DROPPED"""
add_terminal_card(doc, "Privilege Demotion & Credential Erasure", term_drop)

add_heading_2(doc, "3.5 Security Model Reconciliation & Invariant Synthesis")
add_callout_box(doc, [
    ("CORE SCM SECURITY INVARIANT SYNTHESIS\n", True, False, RGB_NAVY, 9.5),
    ("Direct / unmanaged root access  ──▶  DENIED (RFC 7807 403 Forbidden)\n", True, False, RGB_RED, 9.0),
    ("Managed JIT elevation  ──▶  business justification ──▶ Policy Service approval ──▶ ephemeral Vault root secret ──▶ deep read-only inspection ──▶ drop ──▶ memory zeroing", False, False, RGB_DARK, 9.0)
], border_color=HEX_BLUE, fill_color=HEX_GRAY_BG)

# Break to Section 4 & 5
doc.add_page_break()

# =====================================================================
# SECTION 4: TERMINAL STREAM & TRANSPORT ENGINEERING (PHASE 1B)
# =====================================================================
print("Generating Section 4 & 5: Transport & Security Perimeter...")
add_heading_1(doc, "4. Terminal Stream & Transport Engineering (Phase 1b)")

add_heading_2(doc, "Resolving Windows Node.js Stream Buffering & Keystroke Leakage")
add_body_p(doc, 
    "In early iterations, mixing Node.js readline.emitKeypressEvents(process.stdin) in raw mode with standard line readers caused unbuffered keystrokes (such as pressing Y or arrow keys) to leak directly into standard input, corrupting subsequent prompts on Windows."
)
add_bullet(doc, "Maintains a continuous, dedicated line buffer (rl = readline.createInterface({ input: process.stdin, output: process.stdout })).", "Dedicated Buffer: ")
add_bullet(doc, "Disables raw mode manipulation to guarantee full compatibility with Windows PowerShell, CMD, Windows Terminal, and Linux/macOS PTYs.", "Raw Mode Elimination: ")
add_bullet(doc, "Implements an atomic, promise-based term.ask(prompt) function that prevents cross-prompt listener leaks.", "Atomic Prompts: ")

add_heading_2(doc, "Dual-Mode Transport Plane: Live SSH2 & Simulated Engine")
add_bullet(doc, "Instantiates an authenticated ssh2.Client using ephemeral ed25519 or RSA keys resolved from Vault. Enforces a 3,000ms connection timeout and multiplexed stdout/stderr streams.", "1. Live SSH2 Channel: ")
add_bullet(doc, "Seamlessly activates when the target daemon is offline or credentials lack private keys. Accurately simulates Linux kernel state (sysctl), file inspection (cat), processes (ps aux), and benchmark assertions without Docker.", "2. SCM Simulation Engine: ")

# =====================================================================
# SECTION 5: STRICT SCM SECURITY PERIMETER: THE 4 DENIED RIGHTS
# =====================================================================
add_heading_1(doc, "5. Strict SCM Security Perimeter: The 4 Denied Rights")

add_body_p(doc, 
    "In SCM inspection, operators must verify security configuration without modifying or contaminating production state. To protect target environments from accidental configuration drift, privilege abuse, malware execution, or file tampering, @aegis/cli implements the Zero-Mutation Read-Only Invariant via src/security/rightsPolicy.js."
)

# Access Denied Card
violation_banner = """╔════════════════════════════════════════════════════════════════════════════╗
║               ❌ [ACCESS DENIED: SCM POLICY VIOLATION]                     ║
╚════════════════════════════════════════════════════════════════════════════╝
  Denied Right:   Writing to files
  Category:       FILE_WRITE
  Reason:         SCM operates strictly in read-only audit mode. File creation,
                  modification, writing, appending, and in-place replacements
                  are strictly prohibited.
  Blocked Command: echo "test" > /etc/resolv.conf
  Incident UUID:  viol-4487d236
  Audit Ledger:   Recorded in tamper-evident hash-chained audit ledger"""

add_terminal_card(doc, "CRITICAL SECURITY INTERCEPTION — ZERO-MUTATION INVARIANT ENFORCED", violation_banner, is_violation=True)

add_heading_2(doc, "Rule 1: Denied File Mutations (FILE_WRITE)")
add_bullet(doc, "Redirection operators: >, >>, 1>, 2>, &>, >| (e.g. cat > file, echo foo >> /etc/hosts).", "• ")
add_bullet(doc, "Output piping into writing utilities: |\\s*(?:tee|dd)\\b.", "• ")
add_bullet(doc, "File creation and truncation commands: \\b(?:touch|truncate|dd)\\b.", "• ")
add_bullet(doc, "Copy and Move operations: \\b(?:cp|mv)\\b (preventing destination overwrites).", "• ")
add_bullet(doc, "Interactive or stream text editors: \\b(?:nano|vi|vim|emacs|ed|pico|joe)\\b.", "• ")
add_bullet(doc, "In-place stream modification flags: sed -i, awk -i.", "• ")

add_heading_2(doc, "Rule 2: Denied Permission & ACL Modifications (PERMISSION_MODIFY)")
add_bullet(doc, "Linux permission and ownership utilities: \\b(?:chmod|chown|chgrp|setfacl|chattr|fattr)\\b.", "• ")
add_bullet(doc, "Flag-based permission alterations: --chmod, --chown.", "• ")
add_bullet(doc, "Windows Access Control List and attribute utilities: \\b(?:icacls|cacls|attrib)\\b.", "• ")

add_heading_2(doc, "Rule 3: Denied Deletions & Unlinking (FILE_DELETE)")
add_bullet(doc, "Linux deletion and unlinking tools: \\b(?:rm|rmdir|unlink|shred|wipe|srm)\\b.", "• ")
add_bullet(doc, "Windows file removal utilities: \\b(?:del|erase)\\b.", "• ")

add_heading_2(doc, "Rule 4: Denied Direct Root Login & Unmanaged Escalation (ROOT_ESCALATION)")
add_bullet(doc, "Base session rejects username: root immediately with RFC 7807 403 Forbidden.", "• ")
add_bullet(doc, "Unmanaged shell escalation attempts are intercepted: sudo su, su -, su root, sudo -i, sudo bash, doas su.", "• ")
add_bullet(doc, "Managed exception: elevate enters the Phase 1c audited JIT workflow with business justification.", "• ")

add_heading_2(doc, "Incident Interception & Centralized Audit Ledger Emission")
add_body_p(doc, 
    "When a denied command is entered, validateCommand(command) intercepts the input BEFORE transmission to the SSH channel. An ACCESS_DENIED entry is appended to session history with a SHA-256 digest, and a high-priority event is dispatched to audit-service:"
)

audit_json = """{
  "event_type": "SCM_ACCESS_DENIED_VIOLATION",
  "actor_id": "secops-operator",
  "actor_role": "SCM_AUDITOR",
  "payload": {
    "targetAssetId": "00000000-0000-0000-0000-000000000001",
    "details": {
      "sessionId": "sess-9e39c7aa",
      "incidentId": "viol-4487d236",
      "command": "chmod 777 /etc/passwd",
      "category": "PERMISSION_MODIFY",
      "reason": "SCM inspection cannot alter file system permissions, ownership, or access control lists.",
      "action": "BLOCKED"
    },
    "timestamp": "2026-10-02T07:05:30.120Z"
  }
}"""
add_terminal_card(doc, "Audit Service JSON Ledger Payload", audit_json)

# Break to Section 6
doc.add_page_break()

# =====================================================================
# SECTION 6: MICROSERVICES INSPECTION PIPELINE INTEGRATION
# =====================================================================
print("Generating Section 6: Microservices Pipeline...")
add_heading_1(doc, "6. Microservices Inspection Pipeline Integration")

add_body_p(doc,
    "The CLI connects directly to the Aegis SCM microservices cluster via the API Gateway reverse proxy (http://localhost:8081)."
)

# Figure 6.1: Microservices Topology
fig6_path = os.path.join(DIAGRAMS_DIR, 'scm-microservices-topology.jpg')
add_figure_card(doc, "FIGURE 6.1",
    "Aegis SCM Distributed Microservices Cluster & Asynchronous Inspection Pipeline",
    fig6_path,
    "Gateway-mediated service mesh coordinating Policy Service, Assessment Engine, Collector Agents, Finding Service, and SHA-256 Chained Audit Ledger.",
    width_inches=5.8
)

add_heading_2(doc, "5-Stage Assessment Execution Flow")
add_body_p(doc, "When the operator executes scan (or aegis --mode scan), the tool executes a synchronized 5-stage inspection:")

scan_terminal = """[1/5] Querying Policy Service via Gateway (http://localhost:8081)...
      ✔ Selected Policy: CIS Ubuntu Linux 18.04 LTS Benchmark (POL-CIS-UBUNTU-1804 v1.0.0)

[2/5] Triggering Assessment Job in Assessment Service...
      ✔ Assessment Job Queued: ID scan-muqme972 (Status: QUEUED)

[3/5] Executing Read-Only Inspection Controls on aegis-lab-linux...
      ✖ FAIL  CIS-LNX-SSH-01   Ensure SSH PermitRootLogin is disabled
               Expected: "PermitRootLogin no" | Observed: "PermitRootLogin yes"
      ✔ PASS  CIS-LNX-SSH-02   Ensure SSH Protocol 2 is enforced
      ✖ FAIL  CIS-LNX-PW-01    Ensure minimum password length is 14 or greater
               Expected: "PASS_MIN_LEN 14" | Observed: "PASS_MIN_LEN 8"
      ✖ FAIL  CIS-LNX-SYS-03   Ensure fs.protected_symlinks is enabled
               Expected: "fs.protected_symlinks = 1" | Observed: "fs.protected_symlinks = 0"

[4/5] Querying Finding Service for Configuration Drift & Findings...
      ✔ Drift Analysis: 1 unmanaged drifts detected
      ✔ Security Findings: 2 open finding(s)

[5/5] Committing Assessment Attestation into Audit Ledger...
      ✔ Cryptographic attestation committed (SHA-256 Chained)"""

add_terminal_card(doc, "Aegis SCM 5-Stage Automated Assessment Pipeline Execution", scan_terminal)

add_heading_2(doc, "Interactive SCM Commands Reference Table")

# Formatted Command Table
t_cmds = doc.add_table(rows=1, cols=3)
t_cmds.alignment = WD_TABLE_ALIGNMENT.CENTER
set_table_borders(t_cmds)

# Header Row
hdr = t_cmds.rows[0]
make_row_header(hdr)
prevent_row_split(hdr)
for i, h_text in enumerate(["Command", "Action", "Microservice Invoked"]):
    cell = hdr.cells[i]
    set_cell_background(cell, HEX_NAVY)
    set_cell_margins(cell, top=80, bottom=80, left=100, right=100)
    p = cell.paragraphs[0]
    r = p.add_run(h_text)
    r.font.name = "Calibri"
    r.font.size = Pt(8.5)
    r.font.bold = True
    r.font.color.rgb = RGB_WHITE

cmd_rows = [
    ("scan / inspect", "Triggers the complete 5-stage automated SCM assessment", "assessment-service, policy-service, finding-service, audit-service"),
    ("drift", "Fetches active baseline deviations and unreconciled drift", "finding-service (GET /api/v1/drift/:id)"),
    ("findings", "Lists open security vulnerabilities mapped to compliance frameworks", "finding-service (GET /api/v1/findings)"),
    ("policies", "Displays registered CIS and regulatory compliance benchmark policies", "policy-service (GET /api/v1/policies)"),
    ("rights", "Displays the active Rights Denied security policy banner", "Local Policy Engine (rightsPolicy.js)"),
    ("check <ctrl>", "Runs an isolated single CIS control check with expected vs live diff", "Target SSH Transport (sshSession.js)"),
    ("diff <file>", "Compares live target configuration file against golden baseline", "Target SSH Transport (cat)"),
    ("cat <file>", "Safely displays configuration file contents in read-only mode", "Target SSH Transport (cat)"),
    ("sysctl <param>", "Inspects kernel configuration parameter", "Target SSH Transport (sysctl)"),
    ("remediate <ctrl>", "Previews dry-run Ansible remediation playbook without modifying state", "Local Template Engine"),
    ("history", "Displays session command history and SHA-256 integrity digests", "Local Session Log"),
    ("elevate", "Requests policy-governed JIT root inspection; requires business justification", "policy-service, Vault resolver, audit-service"),
    ("drop", "Ends JIT root inspection, restores aegis-audit, zeros privileged material", "Vault resolver, audit-service, session transport"),
    ("exit / quit", "Closes channel, zeros memory credentials, and commits session log", "audit-service (POST /api/v1/audit/events)"),
]

for idx, (c_name, c_act, c_svc) in enumerate(cmd_rows):
    row = t_cmds.add_row()
    prevent_row_split(row)
    bg = HEX_GRAY_BG if idx % 2 == 1 else "FFFFFF"
    for c_i, val in enumerate([c_name, c_act, c_svc]):
        cell = row.cells[c_i]
        set_cell_background(cell, bg)
        set_cell_margins(cell, top=60, bottom=60, left=80, right=80)
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(val)
        if c_i == 0:
            r.font.name = "Consolas"
            r.font.size = Pt(8)
            r.font.bold = True
            r.font.color.rgb = RGB_BLUE
        else:
            r.font.name = "Calibri"
            r.font.size = Pt(8.5)
            r.font.color.rgb = RGB_DARK

spacer = doc.add_paragraph()
spacer.paragraph_format.space_before = Pt(8)
spacer.paragraph_format.space_after = Pt(4)

# Break to Section 7 & 8
doc.add_page_break()

# =====================================================================
# SECTION 7: MEMORY ZEROING & CRYPTOGRAPHIC HYGIENE PROTOCOLS
# =====================================================================
print("Generating Section 7 & 8: Memory Zeroing & Qualification Matrix...")
add_heading_1(doc, "7. Memory Zeroing & Cryptographic Hygiene Protocols")

add_body_p(doc,
    "To comply with Golden Rule 5 (Ephemeral Secrets & Immediate Memory Zeroing), runtime credentials resolved from Vault are strictly guarded:"
)
add_bullet(doc, "Credentials exist only within the ephemeral closure of VaultResolver.withEphemeralCredentials(vaultUri, async (creds) => { ... }).", "• ")
add_bullet(doc, "In the finally block of the resolver, credential properties are explicitly set to null and memory buffers zeroed:", "• ")

code_zero = """finally {
  if (creds) {
    creds.username = null;
    creds.privateKey = null;
    creds.passphrase = null;
    creds.vaultPath = null;
  }
  logger.debug('CLI ephemeral credentials safely zeroed from memory buffer.');
}"""
add_terminal_card(doc, "Rule 5 Memory Zeroing Implementation (vaultResolver.js)", code_zero)

add_bullet(doc, "No plaintext passwords, SSH keys, or access tokens are ever written to disk, cached in dotfiles, or persisted in process state.", "• ")
add_bullet(doc, "Phase 1c applies the same lifecycle discipline to the JIT root secret: it exists only for the elevation window and is cleared on drop or disconnect.", "• ")

# =====================================================================
# SECTION 8: VERIFICATION, TEST SUITES & QUALIFICATION MATRIX
# =====================================================================
add_heading_1(doc, "8. Verification, Test Suites & Qualification Matrix")

add_body_p(doc, 
    "The implementation was qualified across unit, integration, and end-to-end regression suites in the monorepo:"
)

# Qualification Matrix Table
t_qual = doc.add_table(rows=1, cols=3)
t_qual.alignment = WD_TABLE_ALIGNMENT.CENTER
set_table_borders(t_qual)

hdr_q = t_qual.rows[0]
make_row_header(hdr_q)
prevent_row_split(hdr_q)
for i, h_text in enumerate(["Component / Test Suite", "Scope & Invariants Verified", "Result"]):
    cell = hdr_q.cells[i]
    set_cell_background(cell, HEX_NAVY)
    set_cell_margins(cell, top=80, bottom=80, left=100, right=100)
    p = cell.paragraphs[0]
    r = p.add_run(h_text)
    r.font.name = "Calibri"
    r.font.size = Pt(8.5)
    r.font.bold = True
    r.font.color.rgb = RGB_WHITE

qual_rows = [
    ("cli.test.js (UI Colors & Table)", "Unicode width calculation, ANSI escaping, and responsive padding.", "PASS"),
    ("cli.test.js (VaultResolver)", "Vault URI validation (vault://), ephemeral lifecycle, and Rule 5 memory zeroing.", "PASS"),
    ("cli.test.js (Root Login Rejection)", "Rejection of username: 'root' at resolver with RFC 7807 403 Forbidden.", "PASS"),
    ("cli.test.js (SSH Session & Root Block)", "Live and simulation transport switching; immediate error if root attempts login.", "PASS"),
    ("cli.test.js (Denied Right 1: File Write)", "Verification that echo >, cat >>, touch, cp, mv, nano, vi, sed -i are blocked.", "PASS"),
    ("cli.test.js (Denied Right 2: Permissions)", "Verification that chmod, chown, chgrp, setfacl, chattr, icacls, attrib are blocked.", "PASS"),
    ("cli.test.js (Denied Right 3: Deletions)", "Verification that rm, rmdir, unlink, shred, wipe, del are blocked.", "PASS"),
    ("cli.test.js (Denied Right 4: Root Escalation)", "Verification that sudo su, su -, su root, sudo -i, sudo bash are blocked.", "PASS"),
    ("cli.test.js (Read-Only Inspection Allowed)", "Validation that whoami, cat, grep, ps, ls, sysctl, df -h are permitted.", "PASS"),
    ("cli.test.js (Workbench Access Denied)", "Verification of ACCESS_DENIED status tagging, command history hashing, and audit logging.", "PASS"),
    ("cli.test.js (Microservices Assessment)", "Full execution of triggerAssessmentScan, getPolicies, getDrift, and emitAuditEvent.", "PASS"),
    ("Monorepo Microservices Test Suites (18 suites)", "asset-service, policy-service, assessment-service, job-orchestrator, collector, finding-service, audit-service, api-gateway, @aegis/contracts, @aegis/logger, @aegis/messaging.", "PASS"),
]

for idx, (comp, scope, res) in enumerate(qual_rows):
    row = t_qual.add_row()
    prevent_row_split(row)
    bg = HEX_GRAY_BG if idx % 2 == 1 else "FFFFFF"
    for c_i, val in enumerate([comp, scope, res]):
        cell = row.cells[c_i]
        set_cell_background(cell, bg)
        set_cell_margins(cell, top=60, bottom=60, left=80, right=80)
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        if c_i == 2:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run("✔ PASS")
            r.font.name = "Calibri"
            r.font.size = Pt(8)
            r.font.bold = True
            r.font.color.rgb = RGB_GREEN
        elif c_i == 0:
            r = p.add_run(val)
            r.font.name = "Calibri"
            r.font.size = Pt(8.5)
            r.font.bold = True
            r.font.color.rgb = RGB_NAVY
        else:
            r = p.add_run(val)
            r.font.name = "Calibri"
            r.font.size = Pt(8.5)
            r.font.color.rgb = RGB_DARK

spacer = doc.add_paragraph()
spacer.paragraph_format.space_before = Pt(8)
spacer.paragraph_format.space_after = Pt(4)

# Test Execution Output Card
test_output_text = """npm test
ℹ tests 128
ℹ suites 21
ℹ pass 128
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0"""

add_terminal_card(doc, "Automated Verification Test Suite Output (21 Suites / 128 Tests)", test_output_text)

add_callout_box(doc, [
    ("VERIFICATION NOTE:\n", True, False, RGB_NAVY, 9.0),
    ("The 128/128 tests and 21-suite totals are taken from the supplied Phase 1a/1b/1c PR summary. All unit, integration, and security guardrail test suites passed with 100% success rate and zero regressions.", False, False, RGB_DARK, 8.5)
], border_color=HEX_GREEN, fill_color=HEX_GREEN_BG)

# Break to Section 9 & Conclusion
doc.add_page_break()

# =====================================================================
# SECTION 9: CONSISTENCY REVIEW & DOCUMENTATION CORRECTIONS
# =====================================================================
print("Generating Section 9 & Conclusion...")
add_heading_1(doc, "9. Consistency Review & Documentation Corrections")

add_body_p(doc, 
    "This update reconciles the original Phase 1a/1b report with the supplied Phase 1c terminal evidence and PR summary:"
)
add_bullet(doc, "the previous phrase 'root escalation is denied' is narrowed to direct/unmanaged root escalation is denied. elevate is a distinct managed JIT workflow.", "1. Root-Control Semantics: ")
add_bullet(doc, "Phase 1c unlocks additional read visibility, not mutation authority. File writes, permission changes, and deletions remain prohibited in the elevated shell.", "2. Zero-Mutation Under Root: ")
add_bullet(doc, "the base audit credential and JIT root credential are separate ephemeral lifecycles. The JIT secret is destroyed on drop or disconnect.", "3. Credential Lifecycle: ")
add_bullet(doc, "the supported material demonstrates a tamper-evident SHA-256 chained audit ledger. This report deliberately does not claim a Merkle-tree or blockchain implementation because no implementation evidence for those specific structures was supplied.", "4. Audit Terminology: ")
add_bullet(doc, "the earlier report contained 123 tests across 20 suites; the supplied PR summary updates the project total to 128 tests across 21 suites.", "5. Verification Totals: ")

# =====================================================================
# CONCLUSION & DELIVERABLES SIGN-OFF
# =====================================================================
add_heading_1(doc, "Conclusion & Phase 1 Deliverables Sign-off")

add_body_p(doc,
    "Phase 1 establishes a secure foundation for the Aegis SCM Fleet CLI across three coordinated capabilities:"
)
add_bullet(doc, "fleet discovery, posture-first authorization, and least-privilege interactive inspection.", "• Phase 1a: ")
add_bullet(doc, "protocol-separated connectivity across the control plane, message broker, Vault abstraction, and target transport plane.", "• Phase 1b: ")
add_bullet(doc, "policy-approved JIT root inspection with mandatory business justification, ephemeral privileged credentials, explicit audit events, and deterministic demotion.", "• Phase 1c: ")

add_body_p(doc,
    "Across all three phases, the Zero-Mutation invariant remains active: root visibility may expand for authorized deep inspection, but write, permission-modification, deletion, and unmanaged escalation operations remain blocked. Audit records remain SHA-256 chained and credentials are memory-scoped rather than persistently stored."
)

# Final Sign-off Box
add_callout_box(doc, [
    ("FORMAL ENGINEERING SIGN-OFF ATTESTATION\n", True, False, RGB_NAVY, 10.0),
    ("Status: ", True, False, RGB_DARK, 9.0),
    ("PRODUCTION SIGN-OFF APPROVED (Phase 1 Deliverables Complete)\n", True, False, RGB_GREEN, 9.0),
    ("Component: ", True, False, RGB_DARK, 9.0),
    ("@aegis/cli (v1.3.0)\n", False, False, RGB_DARK, 9.0),
    ("Verification: ", True, False, RGB_DARK, 9.0),
    ("128 / 128 Automated Unit & Integration Tests Passing (21 Suites)\n", False, False, RGB_DARK, 9.0),
    ("Audit Hash Chaining: ", True, False, RGB_DARK, 9.0),
    ("SHA-256 Tamper-Evident Ledger Integrity Attested\n", False, False, RGB_DARK, 9.0),
    ("Approved By: ", True, False, RGB_DARK, 9.0),
    ("AEGIS Core Systems Architecture & SecOps Engineering Group", False, False, RGB_NAVY, 9.0)
], border_color=HEX_GREEN, fill_color=HEX_GREEN_BG)

# Save Word Document
doc.save(OUTPUT_DOCX)
print("=============================================================")
print(f"Primary Word document saved: {OUTPUT_DOCX}")
file_size = os.path.getsize(OUTPUT_DOCX)
print(f"File Size: {file_size / 1024:.2f} KB ({file_size} bytes)")

# Copy to user's Downloads folder
try:
    shutil.copyfile(OUTPUT_DOCX, DOWNLOADS_DOCX)
    print(f"Deliverable copied to: {DOWNLOADS_DOCX}")
except Exception as e:
    print(f"Error copying to Downloads: {e}")
print("=============================================================")
