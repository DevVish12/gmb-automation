#!/usr/bin/env python3
"""Build the 1-page GMB operator cheat-sheet PDF (ASCII-safe, core fonts)."""
import os
from fpdf import FPDF

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                   "GMB-Operator-Cheat-Sheet.pdf")

class Sheet(FPDF):
    def header(self):
        self.set_fill_color(17, 17, 17)
        self.rect(0, 0, 210, 26, style="F")
        self.set_y(4)
        self.set_font("helvetica", "B", 15)
        self.set_text_color(255, 184, 12)
        self.cell(0, 8, "GMB Operator Cheat-Sheet", new_x="LMARGIN", new_y="NEXT")
        self.set_font("helvetica", "", 9)
        self.set_text_color(255, 255, 255)
        self.cell(0, 5, "Client add se auto-publish tak  |  TBM par tested, 29 Oct 2026  |  Tool: gmb-demo.duckdns.org", new_x="LMARGIN", new_y="NEXT")
        self.set_y(30)

    def footer(self):
        self.set_y(-12)
        self.set_font("helvetica", "I", 7)
        self.set_text_color(120, 120, 120)
        self.cell(0, 5, "Operator ke liye hai - client ko dashboard link kabhi nahi, sirf reports.  |  Page 1 of 1", align="C")

    def section(self, title, lines):
        self.set_x(self.l_margin)
        self.set_font("helvetica", "B", 11)
        self.set_text_color(17, 17, 17)
        self.cell(0, 6, title, new_x="LMARGIN", new_y="NEXT")
        self.set_font("helvetica", "", 9.5)
        self.set_text_color(40, 40, 40)
        for ln in lines:
            self.set_x(self.l_margin)
            self.multi_cell(0, 5, ln)
        self.ln(1)

pdf = Sheet("P", "mm", "A4")
pdf.set_auto_page_break(auto=True, margin=15)
pdf.set_margins(14, 30, 14)
pdf.add_page()

# Dec 2026: this sheet predates the dry-run lock - its "dry-run OFF" step
# (section 6) no longer applies; dry-run is locked ON.
pdf.set_font("helvetica", "I", 8.5)
pdf.set_text_color(120, 120, 120)
pdf.multi_cell(0, 5, "Note (Dec 2026): ye cheat-sheet dry-run lock se pehle ki hai - isme 'dry-run OFF' wale steps ab lagu nahi hote (dry-run locked ON hai); quota figures bhi us samay ke hain.")
pdf.ln(1)

pdf.section("1. Client add karo (Live mode me, Demo me nahi)", [
    "Clients page -> + Add client -> naam, location, phone, website -> Save.",
])

pdf.section("2. Connect karo - 2 tareeqe, jo suit kare wo", [
    "A) Owner saamne ho (BEST - TBM isi se hua): Audience -> Test users me owner ka email add karo -> "
    "tumhare super_admin login se Connect Google dabao -> popup me owner ka account chuno -> Continue -> Allow. "
    "Is route me Manager invite ki zaroorat NAHI hai.",
    "B) Tum khud manage karoge: client tumhare email (vishalrajput15817@gmail.com) ko apne GBP par Manager banaye -> "
    "tum bhi test user bano -> tumhare account se Connect Google -> Continue -> Allow.",
])

pdf.section("3. Verify karo", [
    'Row me green "Google connected" + "Disconnect" button dikhna chahiye. Nahi dikhe to popup ka AAKHRI page dekho: '
    '"Google connected!" vs "OAuth fail" - wahi batayega kahan atka.',
])

pdf.section("4. Kaam shuru karo", [
    "Profile Audit -> Keywords -> Content Calendar -> Drafts -> client se approval lo.",
])

pdf.section("5. Publish ABHI (DRY-RUN ON hai)", [
    "Semi-automatic: draft ka text + photo COPY karo -> business.google.com kholo -> business chuno -> Add update -> "
    "paste + photo upload -> Publish. Tool taiyaar karega, publish tum manual karoge.",
])

pdf.section("6. Publish BAAD ME (Basic Access milne par)", [
    "Order: (1) Client se Manager invite lo, accept karo. (2) Usi Manager email se access form submit karo. "
    "(3) ~14 din wait. Quota check: 0 QPM = approved nahi, 300 QPM = approved. "
    "(4) Tab tool me dry-run OFF + auto-publish ON -> posts seedha tool se live.",
])

pdf.section("7. Report + renewal", [
    "Mahine ke aakhir me report do (posts, views, calls, direction requests) -> renewal lo.",
])

pdf.set_fill_color(255, 243, 205)
y = pdf.get_y()
pdf.rect(14, y, 182, 30, style="F")
pdf.set_y(y + 2)
pdf.set_x(16)
pdf.set_font("helvetica", "B", 10)
pdf.set_text_color(17, 17, 17)
pdf.cell(0, 5, "3 baatein hamesha yaad rakhna", new_x="LMARGIN", new_y="NEXT")
pdf.set_x(16)
pdf.set_font("helvetica", "", 9.5)
for ln in [
    "- Connect jis account se karoge, tool USI ke businesses dikhayega.",
    "- Testing mode hai: test user ke bina koi account andar nahi aa sakta.",
    "- Owner ko tool me LOGIN nahi karna - sirf popup me Allow karna hai. Ye sab DESKTOP Chrome par karo, mobile par session toot sakta hai.",
]:
    pdf.set_x(16)
    pdf.multi_cell(178, 5, ln)
pdf.set_y(y + 32)
pdf.set_font("helvetica", "I", 8.5)
pdf.set_text_color(120, 120, 120)
pdf.cell(0, 5, "Yaad rahe: Connected hona aur live publish hona do alag cheezein hain - jab tak Basic Access nahi milta, DRY-RUN ON rahega.", new_x="LMARGIN", new_y="NEXT")

pdf.output(OUT)
print("wrote", OUT)
