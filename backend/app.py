import os
import sqlite3
import uuid
from datetime import date, datetime
from functools import wraps

from flask import Flask, g, jsonify, request, send_file
from fpdf import FPDF
from itsdangerous import BadSignature, URLSafeSerializer
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
signer = URLSafeSerializer("change-me-en-production")
DB = "data.db"
UPLOADS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(UPLOADS, exist_ok=True)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024


@app.errorhandler(413)
def too_big(_):
    return jsonify(error="Fichier trop lourd (10 Mo maximum)"), 413


COMPETENCES = [
    "Ponctualité et assiduité",
    "Qualité du travail",
    "Respect des délais",
    "Autonomie",
    "Communication",
    "Travail en équipe",
    "Esprit d'initiative",
    "Capacité d'apprentissage",
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS report_versions(
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    version_num INTEGER NOT NULL,
    filename TEXT NOT NULL,
    stored TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'en_attente',
    feedback TEXT DEFAULT '',
    admin_feedback TEXT DEFAULT '',
    reviewed_by INTEGER,
    admin_reviewed_by INTEGER,
    reviewed_at TEXT,
    admin_reviewed_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS attestations(
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    report_id INTEGER,
    company_name TEXT DEFAULT '',
    company_address TEXT DEFAULT '',
    role_title TEXT DEFAULT 'Stagiaire',
    start_date TEXT DEFAULT '',
    end_date TEXT DEFAULT '',
    missions TEXT DEFAULT '',
    gratification TEXT DEFAULT '',
    filename TEXT NOT NULL,
    stored TEXT NOT NULL,
    issued_by INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT, role TEXT, tutor_id INTEGER, created_at TEXT, last_login TEXT, deleted_email TEXT, deleted_at TEXT);
CREATE TABLE IF NOT EXISTS competences(id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE IF NOT EXISTS evaluations(id INTEGER PRIMARY KEY, user_id INTEGER, comment TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS scores(evaluation_id INTEGER, competence_id INTEGER, score INTEGER, PRIMARY KEY(evaluation_id, competence_id));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, user_id INTEGER, report_date TEXT, filename TEXT, stored TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS admin_emails(email TEXT PRIMARY KEY);
"""


def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_):
    conn = g.pop("db", None)
    if conn:
        conn.close()


def auth(*roles):
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            token = request.headers.get("Authorization", "").removeprefix("Bearer ")
            try:
                user_id = signer.loads(token)
            except BadSignature:
                return jsonify(error="Non connecté"), 401
            g.user = db().execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
            if not g.user:
                return jsonify(error="Non connecté"), 401
            if g.user["role"] == "supprime":
                return jsonify(error="Ton compte a été supprimé par le responsable de stage.", deleted=True), 401
            if g.user["role"] not in roles:
                return jsonify(error="Accès refusé"), 403
            return f(*args, **kwargs)

        return wrapper

    return decorator


def login_response(user_id):
    db().execute("UPDATE users SET last_login=CURRENT_TIMESTAMP WHERE id=?", (user_id,))
    db().commit()
    u = db().execute("SELECT id, name, role FROM users WHERE id=?", (user_id,)).fetchone()
    return jsonify(token=signer.dumps(user_id), user=dict(u))


@app.post("/api/register")
def register():
    d = request.get_json()
    name, email, pwd = (d.get("name") or "").strip(), (d.get("email") or "").strip().lower(), d.get("password") or ""
    if not name or "@" not in email or len(pwd) < 6:
        return jsonify(error="Remplis tous les champs (mot de passe : 6 caractères min.)"), 400
    is_admin = db().execute("SELECT 1 FROM admin_emails WHERE email=?", (email,)).fetchone()
    try:
        cur = db().execute(
            "INSERT INTO users(name, email, password, role, created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)",
            (name, email, generate_password_hash(pwd), "admin" if is_admin else "attente"),
        )
        db().commit()
    except sqlite3.IntegrityError:
        return jsonify(error="Cet email a déjà un compte"), 409
    return login_response(cur.lastrowid)


@app.post("/api/login")
def login():
    d = request.get_json()
    email, pwd = (d.get("email") or "").strip().lower(), d.get("password") or ""
    u = db().execute("SELECT id, password FROM users WHERE email=?", (email,)).fetchone()
    if u and check_password_hash(u["password"], pwd):
        return login_response(u["id"])
    gone = db().execute("SELECT password FROM users WHERE deleted_email=? AND role='supprime'", (email,)).fetchall()
    if any(check_password_hash(row["password"], pwd) for row in gone):
        return jsonify(error="Ce compte a été supprimé par le responsable de stage.", deleted=True), 403
    return jsonify(error="Email ou mot de passe incorrect"), 400


def evaluations_of(user_id):
    out = []
    for e in db().execute("SELECT * FROM evaluations WHERE user_id=? ORDER BY id DESC", (user_id,)).fetchall():
        scores = db().execute(
            """SELECT c.name, s.score FROM scores s JOIN competences c ON c.id = s.competence_id
               WHERE s.evaluation_id=? ORDER BY c.id""",
            (e["id"],),
        ).fetchall()
        average = round(sum(s["score"] for s in scores) / len(scores), 1) if scores else 0
        out.append(
            {"id": e["id"], "created_at": e["created_at"], "comment": e["comment"], "average": average,
             "scores": [dict(s) for s in scores]}
        )
    return out


@app.get("/api/competences")
def list_competences():
    return jsonify([dict(c) for c in db().execute("SELECT id, name FROM competences ORDER BY id")])


@app.get("/api/evaluations")
@auth("stagiaire")
def my_evaluations():
    return jsonify(evaluations_of(g.user["id"]))


@app.post("/api/evaluations")
@auth("stagiaire")
def create_evaluation():
    d = request.get_json()
    given = d.get("scores") or {}
    try:
        values = {c["id"]: int(given[str(c["id"])]) for c in db().execute("SELECT id FROM competences")}
    except (KeyError, ValueError, TypeError):
        return jsonify(error="Note toutes les compétences"), 400
    if not all(1 <= v <= 5 for v in values.values()):
        return jsonify(error="Les notes vont de 1 à 5"), 400
    cur = db().execute(
        "INSERT INTO evaluations(user_id, comment) VALUES(?,?)", (g.user["id"], (d.get("comment") or "").strip())
    )
    db().executemany("INSERT INTO scores VALUES(?,?,?)", [(cur.lastrowid, i, v) for i, v in values.items()])
    db().commit()
    return jsonify(ok=True), 201


@app.get("/api/me")
@auth("attente", "stagiaire", "tuteur", "admin")
def me():
    return jsonify(id=g.user["id"], name=g.user["name"], role=g.user["role"])


@app.get("/api/admin/users")
@auth("admin")
def admin_users():
    users = db().execute(
        """SELECT u.id, u.name, u.email, u.role, u.tutor_id, t.name AS tutor_name, u.created_at, u.last_login
           FROM users u LEFT JOIN users t ON t.id = u.tutor_id
           WHERE u.role NOT IN ('admin', 'supprime') ORDER BY u.role = 'attente' DESC, u.id DESC"""
    ).fetchall()
    tutors = db().execute("SELECT id, name FROM users WHERE role='tuteur' ORDER BY name").fetchall()
    stats = {
        "reports": db().execute("SELECT COUNT(*) FROM report_versions").fetchone()[0],
        "attestations": db().execute("SELECT COUNT(*) FROM attestations").fetchone()[0],
    }
    return jsonify(users=[dict(u) for u in users], tutors=[dict(t) for t in tutors], stats=stats)


@app.patch("/api/admin/users/<int:user_id>")
@auth("admin")
def admin_set_role(user_id):
    d = request.get_json()
    role = d.get("role")
    u = db().execute("SELECT id, role FROM users WHERE id=? AND role NOT IN ('admin', 'supprime')", (user_id,)).fetchone()
    if not u or role not in ("stagiaire", "tuteur"):
        return jsonify(error="Requête invalide"), 400
    tutor_id = None
    if role == "stagiaire":
        try:
            tutor_id = int(d.get("tutor_id"))
        except (TypeError, ValueError):
            return jsonify(error="Choisis le tuteur de ce stagiaire"), 400
        if not db().execute("SELECT 1 FROM users WHERE id=? AND role='tuteur'", (tutor_id,)).fetchone():
            return jsonify(error="Choisis le tuteur de ce stagiaire"), 400
    if u["role"] == "tuteur" and role != "tuteur" and db().execute("SELECT 1 FROM users WHERE tutor_id=?", (user_id,)).fetchone():
        return jsonify(error="Ce tuteur a encore des stagiaires : change d'abord leur tuteur"), 409
    db().execute("UPDATE users SET role=?, tutor_id=? WHERE id=?", (role, tutor_id, user_id))
    db().commit()
    return jsonify(ok=True)


@app.delete("/api/admin/users/<int:user_id>")
@auth("admin")
def admin_delete_user(user_id):
    u = db().execute("SELECT id, role FROM users WHERE id=? AND role IN ('stagiaire', 'tuteur', 'attente')", (user_id,)).fetchone()
    if not u:
        return jsonify(error="Compte introuvable"), 404
    if u["role"] == "tuteur" and db().execute("SELECT 1 FROM users WHERE tutor_id=?", (user_id,)).fetchone():
        return jsonify(error="Ce tuteur a encore des stagiaires : change d'abord leur tuteur"), 409
    for r in db().execute("SELECT stored FROM reports WHERE user_id=?", (user_id,)).fetchall():
        path = os.path.join(UPLOADS, r["stored"])
        if os.path.exists(path):
            os.remove(path)
    for r in db().execute("SELECT stored FROM report_versions WHERE user_id=?", (user_id,)).fetchall():
        path = os.path.join(UPLOADS, r["stored"])
        if os.path.exists(path):
            os.remove(path)
    for a in db().execute("SELECT stored FROM attestations WHERE user_id=?", (user_id,)).fetchall():
        path = os.path.join(UPLOADS, a["stored"])
        if os.path.exists(path):
            os.remove(path)
    db().execute("DELETE FROM attestations WHERE user_id=?", (user_id,))
    db().execute("DELETE FROM report_versions WHERE user_id=?", (user_id,))
    db().execute("DELETE FROM reports WHERE user_id=?", (user_id,))
    db().execute("DELETE FROM scores WHERE evaluation_id IN (SELECT id FROM evaluations WHERE user_id=?)", (user_id,))
    db().execute("DELETE FROM evaluations WHERE user_id=?", (user_id,))
    db().execute(
        """UPDATE users SET role='supprime', tutor_id=NULL, deleted_email=email, deleted_at=CURRENT_TIMESTAMP,
           email='supprime-' || id || '@supprime.invalid', name='Compte supprimé' WHERE id=?""",
        (user_id,),
    )
    db().commit()
    return jsonify(ok=True)


@app.get("/api/interns")
@auth("tuteur")
def interns():
    rows = db().execute("SELECT id, name, email FROM users WHERE tutor_id=? ORDER BY name", (g.user["id"],)).fetchall()
    out = []
    for r in rows:
        evals = evaluations_of(r["id"])
        out.append({**dict(r), "count": len(evals), "last": evals[0] if evals else None})
    return jsonify(out)


@app.get("/api/interns/<int:intern_id>/evaluations")
@auth("tuteur")
def intern_evaluations(intern_id):
    intern = db().execute("SELECT id, name FROM users WHERE id=? AND tutor_id=?", (intern_id, g.user["id"])).fetchone()
    if not intern:
        return jsonify(error="Stagiaire introuvable"), 404
    return jsonify(intern=dict(intern), evaluations=evaluations_of(intern_id))


def reports_of(user_id):
    rows = db().execute(
        "SELECT id, report_date, filename, created_at FROM reports WHERE user_id=? ORDER BY report_date DESC, id DESC",
        (user_id,),
    ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/reports")
@auth("stagiaire")
def my_reports():
    return jsonify(reports_of(g.user["id"]))


@app.post("/api/reports")
@auth("stagiaire")
def upload_report():
    f = request.files.get("file")
    try:
        day = date.fromisoformat(request.form.get("date", ""))
    except ValueError:
        return jsonify(error="Choisis la date du rapport"), 400
    if not f or not f.filename.lower().endswith(".pdf"):
        return jsonify(error="Le rapport doit être un fichier PDF"), 400
    if f.stream.read(5) != b"%PDF-":
        return jsonify(error="Ce fichier n'est pas un vrai PDF"), 400
    f.stream.seek(0)
    stored = uuid.uuid4().hex + ".pdf"
    f.save(os.path.join(UPLOADS, stored))
    db().execute(
        "INSERT INTO reports(user_id, report_date, filename, stored) VALUES(?,?,?,?)",
        (g.user["id"], day.isoformat(), os.path.basename(f.filename), stored),
    )
    db().commit()
    return jsonify(ok=True), 201


@app.get("/api/reports/<int:report_id>/file")
@auth("stagiaire", "tuteur")
def report_file(report_id):
    r = db().execute(
        "SELECT r.*, u.tutor_id FROM reports r JOIN users u ON u.id = r.user_id WHERE r.id=?", (report_id,)
    ).fetchone()
    if not r or g.user["id"] not in (r["user_id"], r["tutor_id"]):
        return jsonify(error="Rapport introuvable"), 404
    return send_file(os.path.join(UPLOADS, r["stored"]), mimetype="application/pdf", download_name=r["filename"])


@app.delete("/api/reports/<int:report_id>")
@auth("stagiaire")
def delete_report(report_id):
    r = db().execute("SELECT stored FROM reports WHERE id=? AND user_id=?", (report_id, g.user["id"])).fetchone()
    if not r:
        return jsonify(error="Rapport introuvable"), 404
    db().execute("DELETE FROM reports WHERE id=?", (report_id,))
    db().commit()
    path = os.path.join(UPLOADS, r["stored"])
    if os.path.exists(path):
        os.remove(path)
    return jsonify(ok=True)


@app.get("/api/interns/<int:intern_id>/reports")
@auth("tuteur")
def intern_reports(intern_id):
    if not db().execute("SELECT 1 FROM users WHERE id=? AND tutor_id=?", (intern_id, g.user["id"])).fetchone():
        return jsonify(error="Stagiaire introuvable"), 404
    return jsonify(reports_of(intern_id))


def can_view_report(report_row):
    if g.user["role"] == "admin":
        return True
    if g.user["role"] == "stagiaire" and report_row["user_id"] == g.user["id"]:
        return True
    if g.user["role"] == "tuteur" and report_row["tutor_id"] == g.user["id"]:
        return True
    return False


def safe_pdf_text(text):
    return (text or "").encode("latin-1", "replace").decode("latin-1")


def generate_attestation_pdf(intern_row, report_row, admin_name, details):
    stored = uuid.uuid4().hex + ".pdf"
    filepath = os.path.join(UPLOADS, stored)

    company_name = (details.get("company_name") or "").strip()
    company_address = (details.get("company_address") or "").strip()
    role_title = (details.get("role_title") or "Stagiaire").strip()
    start_date = (details.get("start_date") or "").strip()
    end_date = (details.get("end_date") or "").strip()
    missions = (details.get("missions") or "").strip()
    gratification = (details.get("gratification") or "").strip()
    today_str = datetime.now().strftime("%d/%m/%Y")

    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=18)

    # En-tête entreprise (haut gauche)
    pdf.set_text_color(20, 20, 20)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 6, safe_pdf_text(company_name.upper()), new_x="LMARGIN", new_y="NEXT")
    if company_address:
        pdf.set_font("Helvetica", "", 10)
        for line in company_address.splitlines():
            pdf.cell(0, 5, safe_pdf_text(line.strip()), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(4)
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 6, safe_pdf_text(f"Fait le {today_str}"), align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)
    pdf.set_font("Helvetica", "", 10.5)
    pdf.cell(0, 6, safe_pdf_text(f"Objet : Attestation de stage / {intern_row['name']}"), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(8)
    pdf.set_font("Helvetica", "BU", 13)
    pdf.cell(0, 8, safe_pdf_text("CERTIFICAT DE FIN DE STAGE"), align="C", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(8)
    pdf.set_font("Helvetica", "", 10.5)
    intro = (
        f"Je soussigne(e) {admin_name}, agissant en qualite de Responsable de stage de la structure "
        f"{company_name}, atteste et certifie par la presente que :"
    )
    pdf.multi_cell(0, 6, safe_pdf_text(intro))

    pdf.ln(5)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 7, safe_pdf_text(f"{intern_row['name']} ({intern_row['email']})"), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(3)
    pdf.set_font("Helvetica", "", 10.5)
    period_text = (
        f"- a effectue un stage au sein de {company_name} en qualite de {role_title}, "
        f"du {start_date} au {end_date}."
    )
    pdf.multi_cell(0, 6, safe_pdf_text(period_text))

    pdf.ln(3)
    missions_text = f"- a effectue les missions suivantes : {missions}."
    pdf.multi_cell(0, 6, safe_pdf_text(missions_text))

    if gratification:
        pdf.ln(3)
        pdf.multi_cell(0, 6, safe_pdf_text(f"- gratification de stage : {gratification}."))

    pdf.ln(6)
    pdf.multi_cell(
        0,
        6,
        safe_pdf_text(
            "Cette attestation est delivree a l'interesse(e) pour servir et valoir ce que de droit."
        ),
    )

    pdf.ln(10)
    pdf.set_font("Helvetica", "B", 10.5)
    pdf.cell(0, 6, safe_pdf_text(f"Fait le {today_str}"), align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)
    pdf.cell(0, 6, safe_pdf_text(admin_name), align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 6, safe_pdf_text("Signature / Responsable de stage"), align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.output(filepath)

    clean_name = "".join(c if c.isalnum() or c in (" ", "-", "_") else "_" for c in intern_row["name"]).strip()
    filename = f"Certificat_Fin_Stage_{clean_name}.pdf"
    return filename, stored


@app.get("/api/rapports")
@auth("stagiaire", "tuteur", "admin")
def list_rapports():
    sql = """
        SELECT rv.id, rv.user_id, rv.version_num, rv.filename, rv.status,
               rv.feedback, rv.admin_feedback, rv.reviewed_at, rv.admin_reviewed_at, rv.created_at,
               u.name AS intern_name, u.tutor_id, t.name AS tutor_name,
               rev.name AS reviewer_name, adm.name AS admin_reviewer_name
        FROM report_versions rv
        JOIN users u ON u.id = rv.user_id
        LEFT JOIN users t ON t.id = u.tutor_id
        LEFT JOIN users rev ON rev.id = rv.reviewed_by
        LEFT JOIN users adm ON adm.id = rv.admin_reviewed_by
        WHERE 1=1
    """
    params = []
    if g.user["role"] == "stagiaire":
        sql += " AND rv.user_id = ?"
        params.append(g.user["id"])
    elif g.user["role"] == "tuteur":
        sql += " AND u.tutor_id = ?"
        params.append(g.user["id"])
    sql += " ORDER BY rv.id DESC"
    return jsonify([dict(r) for r in db().execute(sql, params).fetchall()])


@app.post("/api/rapports")
@auth("stagiaire")
def create_rapport():
    f = request.files.get("file")
    if not f or not f.filename.lower().endswith(".pdf"):
        return jsonify(error="Le rapport doit être un fichier PDF"), 400
    if f.stream.read(5) != b"%PDF-":
        return jsonify(error="Ce fichier n'est pas un vrai PDF"), 400
    f.stream.seek(0)

    last_ver = db().execute(
        "SELECT COALESCE(MAX(version_num), 0) FROM report_versions WHERE user_id=?",
        (g.user["id"],),
    ).fetchone()[0]
    next_ver = last_ver + 1
    stored = uuid.uuid4().hex + ".pdf"
    f.save(os.path.join(UPLOADS, stored))

    db().execute(
        """INSERT INTO report_versions(user_id, version_num, filename, stored, status)
           VALUES(?,?,?,?,'en_attente')""",
        (g.user["id"], next_ver, os.path.basename(f.filename), stored),
    )
    db().commit()
    return jsonify(ok=True, version_num=next_ver), 201


@app.get("/api/rapports/<int:rapport_id>/file")
@auth("stagiaire", "tuteur", "admin")
def get_rapport_file(rapport_id):
    r = db().execute(
        """SELECT rv.*, u.tutor_id
           FROM report_versions rv JOIN users u ON u.id = rv.user_id
           WHERE rv.id=?""",
        (rapport_id,),
    ).fetchone()
    if not r or not can_view_report(r):
        return jsonify(error="Rapport introuvable"), 404
    return send_file(
        os.path.join(UPLOADS, r["stored"]),
        mimetype="application/pdf",
        download_name=r["filename"],
    )


@app.patch("/api/rapports/<int:rapport_id>/review")
@auth("tuteur", "admin")
def review_rapport(rapport_id):
    d = request.get_json() or {}
    status = d.get("status")
    if status not in ("valide", "a_ameliorer"):
        return jsonify(error="Statut invalide"), 400

    r = db().execute(
        """SELECT rv.id, rv.user_id, rv.version_num, rv.filename, rv.feedback, rv.admin_feedback,
                  u.name AS intern_name, u.email AS intern_email, u.tutor_id, t.name AS tutor_name
           FROM report_versions rv
           JOIN users u ON u.id = rv.user_id
           LEFT JOIN users t ON t.id = u.tutor_id
           WHERE rv.id=?""",
        (rapport_id,),
    ).fetchone()
    if not r or (g.user["role"] == "tuteur" and r["tutor_id"] != g.user["id"]):
        return jsonify(error="Accès refusé"), 403

    if g.user["role"] == "admin":
        comment = (d.get("admin_feedback") if "admin_feedback" in d else d.get("feedback") or "").strip()
        if status == "a_ameliorer" and not comment:
            return jsonify(error="Indique ton commentaire avant de demander des améliorations"), 400
        db().execute(
            """UPDATE report_versions
               SET status=?, admin_feedback=?, admin_reviewed_by=?, admin_reviewed_at=CURRENT_TIMESTAMP
               WHERE id=?""",
            (status, comment, g.user["id"], rapport_id),
        )
    else:
        comment = (d.get("feedback") or "").strip()
        if status == "a_ameliorer" and not comment:
            return jsonify(error="Indique ce qu'il faut améliorer avant de renvoyer"), 400
        db().execute(
            """UPDATE report_versions
               SET status=?, feedback=?, reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP
               WHERE id=?""",
            (status, comment, g.user["id"], rapport_id),
        )

    db().commit()
    return jsonify(ok=True)


@app.get("/api/attestations")
@auth("admin", "stagiaire")
def list_attestations():
    sql = """
        SELECT a.id, a.user_id, a.report_id, a.company_name, a.company_address,
               a.role_title, a.start_date, a.end_date, a.missions, a.gratification,
               a.filename, a.created_at,
               u.name AS intern_name, u.email AS intern_email,
               t.name AS tutor_name,
               rv.version_num, rv.filename AS report_filename,
               adm.name AS issued_by_name
        FROM attestations a
        JOIN users u ON u.id = a.user_id
        LEFT JOIN users t ON t.id = u.tutor_id
        LEFT JOIN report_versions rv ON rv.id = a.report_id
        LEFT JOIN users adm ON adm.id = a.issued_by
        WHERE 1=1
    """
    params = []
    if g.user["role"] == "stagiaire":
        sql += " AND a.user_id = ?"
        params.append(g.user["id"])
    sql += " ORDER BY u.name ASC, a.id DESC"
    return jsonify([dict(row) for row in db().execute(sql, params).fetchall()])


@app.post("/api/attestations/generate/<int:rapport_id>")
@auth("admin")
def generate_attestation_route(rapport_id):
    d = request.get_json() or {}
    company_name = (d.get("company_name") or "").strip()
    start_date = (d.get("start_date") or "").strip()
    end_date = (d.get("end_date") or "").strip()
    missions = (d.get("missions") or "").strip()

    if not company_name or not start_date or not end_date or not missions:
        return jsonify(
            error="Renseigne au minimum le nom de l'entreprise, la date de début, la date de fin et les missions réalisées"
        ), 400

    r = db().execute(
        """SELECT rv.id, rv.user_id, rv.version_num, rv.filename, rv.status,
                  u.name AS intern_name, u.email AS intern_email, t.name AS tutor_name
           FROM report_versions rv
           JOIN users u ON u.id = rv.user_id
           LEFT JOIN users t ON t.id = u.tutor_id
           WHERE rv.id=?""",
        (rapport_id,),
    ).fetchone()
    if not r:
        return jsonify(error="Rapport introuvable"), 404
    if r["status"] != "valide":
        return jsonify(error="Le rapport doit être validé avant de générer une attestation"), 400

    intern_info = {
        "name": r["intern_name"],
        "email": r["intern_email"],
        "tutor_name": r["tutor_name"],
    }
    att_filename, att_stored = generate_attestation_pdf(intern_info, r, g.user["name"], d)
    cur = db().execute(
        """INSERT INTO attestations(
               user_id, report_id, company_name, company_address, role_title,
               start_date, end_date, missions, gratification, filename, stored, issued_by
           ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            r["user_id"],
            rapport_id,
            company_name,
            (d.get("company_address") or "").strip(),
            (d.get("role_title") or "Stagiaire").strip(),
            start_date,
            end_date,
            missions,
            (d.get("gratification") or "").strip(),
            att_filename,
            att_stored,
            g.user["id"],
        ),
    )
    db().commit()
    return jsonify(ok=True, id=cur.lastrowid), 201


@app.get("/api/attestations/<int:att_id>/file")
@auth("admin", "stagiaire")
def get_attestation_file(att_id):
    a = db().execute("SELECT * FROM attestations WHERE id=?", (att_id,)).fetchone()
    if not a:
        return jsonify(error="Attestation introuvable"), 404
    if g.user["role"] == "stagiaire" and a["user_id"] != g.user["id"]:
        return jsonify(error="Accès refusé"), 403
    return send_file(
        os.path.join(UPLOADS, a["stored"]),
        mimetype="application/pdf",
        download_name=a["filename"],
    )


@app.delete("/api/attestations/<int:att_id>")
@auth("admin")
def delete_attestation(att_id):
    a = db().execute("SELECT stored FROM attestations WHERE id=?", (att_id,)).fetchone()
    if not a:
        return jsonify(error="Attestation introuvable"), 404
    db().execute("DELETE FROM attestations WHERE id=?", (att_id,))
    db().commit()
    path = os.path.join(UPLOADS, a["stored"])
    if os.path.exists(path):
        os.remove(path)
    return jsonify(ok=True)


with sqlite3.connect(DB) as conn:
    conn.executescript(SCHEMA)
    for col in ("created_at", "last_login", "deleted_email", "deleted_at"):
        try:
            conn.execute(f"ALTER TABLE users ADD COLUMN {col} TEXT")
        except sqlite3.OperationalError:
            pass
    for col_def in (
        "admin_feedback TEXT DEFAULT ''",
        "admin_reviewed_by INTEGER",
        "admin_reviewed_at TEXT",
    ):
        try:
            conn.execute(f"ALTER TABLE report_versions ADD COLUMN {col_def}")
        except sqlite3.OperationalError:
            pass
    for col_def in (
        "company_name TEXT DEFAULT ''",
        "company_address TEXT DEFAULT ''",
        "role_title TEXT DEFAULT 'Stagiaire'",
        "start_date TEXT DEFAULT ''",
        "end_date TEXT DEFAULT ''",
        "missions TEXT DEFAULT ''",
        "gratification TEXT DEFAULT ''",
    ):
        try:
            conn.execute(f"ALTER TABLE attestations ADD COLUMN {col_def}")
        except sqlite3.OperationalError:
            pass
    if not conn.execute("SELECT 1 FROM competences").fetchone():
        conn.executemany("INSERT INTO competences(name) VALUES(?)", [(c,) for c in COMPETENCES])

if __name__ == "__main__":
    app.run(debug=True, port=5001)
