import { useEffect, useState } from "react";

const STATUS_LABELS = {
  en_attente: { text: "En attente", cls: "wait" },
  a_ameliorer: { text: "À améliorer", cls: "corr" },
  valide: { text: "Validé", cls: "ok" },
};

export default function RapportsTab({ token, user, viewMode = "rapports", onResubmit, onOpenAttestations }) {
  const [rapports, setRapports] = useState([]);
  const [file, setFile] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const authHeaders = { Authorization: `Bearer ${token}` };

  async function loadRapports() {
    const res = await fetch("/api/rapports", { headers: authHeaders });
    const data = await res.json();
    if (res.ok) setRapports(data);
  }

  useEffect(() => {
    loadRapports();
  }, []);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return setError("Choisis un fichier PDF");
    setError("");
    setLoading(true);
    const form = new FormData();
    form.append("file", file);

    const res = await fetch("/api/rapports", {
      method: "POST",
      headers: authHeaders,
      body: form,
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error || "Erreur lors de l'envoi");
    setFile(null);
    e.target.reset();
    loadRapports();
  }

  async function openPdf(id) {
    const res = await fetch(`/api/rapports/${id}/file`, { headers: authHeaders });
    if (!res.ok) return setError("Impossible d'ouvrir le PDF");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function downloadPdf(id, filename = "rapport.pdf") {
    setError("");
    const res = await fetch(`/api/rapports/${id}/file`, { headers: authHeaders });
    if (!res.ok) return setError("Impossible de télécharger le PDF");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleReview(r, status) {
    const isAdmin = user.role === "admin";
    const currentText = drafts[r.id] ?? (isAdmin ? r.admin_feedback : r.feedback) ?? "";
    if (status === "a_ameliorer" && !currentText.trim()) {
      return setError("Indique ce qu'il faut améliorer avant de renvoyer");
    }
    setError("");
    setNotice("");
    const payload = isAdmin
      ? { status, admin_feedback: currentText }
      : { status, feedback: currentText };

    const res = await fetch(`/api/rapports/${r.id}/review`, {
      method: "PATCH",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return setError(data.error || "Erreur lors de la validation");
    if (isAdmin && status === "valide") {
      setNotice(`Rapport de ${r.intern_name} validé. Tu peux maintenant renseigner et générer son attestation dans l'onglet Attestations.`);
    }
    loadRapports();
  }

  if (user.role === "stagiaire" && viewMode === "commentaires") {
    const commented = rapports.filter(
      (r) => (r.feedback && r.feedback.trim() !== "") || (r.admin_feedback && r.admin_feedback.trim() !== "")
    );

    return (
      <div>
        {error && <p className="error">{error}</p>}
        <div className="row" style={{ marginBottom: 16 }}>
          <h2>Commentaires sur mes rapports</h2>
          {onResubmit && (
            <button type="button" className="btn small" onClick={onResubmit}>
              Resoumettre un rapport modifié
            </button>
          )}
        </div>

        {commented.length === 0 ? (
          <p className="sub">Aucun commentaire du tuteur ou du responsable de stage pour le moment.</p>
        ) : (
          <ul className="reports">
            {commented.map((r) => {
              const st = STATUS_LABELS[r.status] || STATUS_LABELS.en_attente;
              return (
                <li key={r.id} style={{ flexDirection: "column", alignItems: "stretch" }}>
                  <div className="row">
                    <div>
                      <b>
                        Version v{r.version_num} — {r.filename}
                      </b>
                      <small>Déposé le {r.created_at}</small>
                    </div>
                    <div className="row-btns">
                      <span className={`status ${st.cls}`}>{st.text}</span>
                      <button type="button" className="link" onClick={() => openPdf(r.id)}>
                        Ouvrir PDF
                      </button>
                      <button type="button" className="link" onClick={() => downloadPdf(r.id, r.filename)}>
                        Télécharger PDF
                      </button>
                    </div>
                  </div>

                  {r.feedback && (
                    <div className="feedback-box">
                      <b>Commentaire du tuteur{r.reviewer_name ? ` (${r.reviewer_name})` : ""} :</b> {r.feedback}
                    </div>
                  )}

                  {r.admin_feedback && (
                    <div className="feedback-box">
                      <b>Commentaire du responsable de stage{r.admin_reviewer_name ? ` (${r.admin_reviewer_name})` : ""} :</b> {r.admin_feedback}
                    </div>
                  )}

                  {r.status === "a_ameliorer" && onResubmit && (
                    <div className="row-btns" style={{ marginTop: 10 }}>
                      <button type="button" className="btn small" onClick={onResubmit}>
                        Resoumettre une nouvelle version
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  if (user.role === "stagiaire") {
    const needsRevision = rapports.length > 0 && rapports[0].status === "a_ameliorer";

    return (
      <div>
        {error && <p className="error">{error}</p>}

        <form className="panel" onSubmit={handleUpload}>
          <h3>
            {needsRevision
              ? `Resoumettre mon rapport modifié (Version v${rapports.length + 1})`
              : rapports.length > 0
                ? `Déposer une nouvelle version (Version v${rapports.length + 1})`
                : "Déposer mon rapport de stage (PDF)"}
          </h3>
          {needsRevision && (
            <p className="sub">
              Des améliorations ont été demandées sur la version v{rapports[0].version_num}. Consulte l'onglet Commentaires puis dépose ton fichier corrigé ci-dessous.
            </p>
          )}
          <label>Fichier PDF</label>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <div className="actions">
            <button className="btn" type="submit" disabled={loading || !file}>
              {loading
                ? "Envoi..."
                : rapports.length > 0
                  ? "Resoumettre le rapport"
                  : "Déposer le rapport"}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div>
      {error && <p className="error">{error}</p>}
      {notice && (
        <div className="panel row" style={{ marginBottom: 16 }}>
          <span>{notice}</span>
          {onOpenAttestations && (
            <button type="button" className="btn small" onClick={onOpenAttestations}>
              Aller aux attestations
            </button>
          )}
        </div>
      )}

      <h2>Rapports reçus</h2>

      {rapports.length === 0 ? (
        <p className="sub">Aucun rapport pour le moment.</p>
      ) : (
        <ul className="reports">
          {rapports.map((r) => {
            const st = STATUS_LABELS[r.status] || STATUS_LABELS.en_attente;
            const isAdmin = user.role === "admin";
            const isTutor = user.role === "tuteur";
            const draftValue = drafts[r.id] ?? (isAdmin ? r.admin_feedback : r.feedback) ?? "";

            return (
              <li key={r.id} style={{ flexDirection: "column", alignItems: "stretch" }}>
                <div className="row">
                  <div>
                    <b>
                      Version v{r.version_num} — {r.filename}
                    </b>
                    <small>
                      Stagiaire : {r.intern_name} •{" "}
                      {r.tutor_name && `Tuteur : ${r.tutor_name} • `}
                      Déposé le {r.created_at}
                    </small>
                  </div>
                  <div className="row-btns">
                    <span className={`status ${st.cls}`}>{st.text}</span>
                    <button
                      type="button"
                      className="link"
                      onClick={() => openPdf(r.id)}
                    >
                      Ouvrir PDF
                    </button>
                    <button
                      type="button"
                      className="link"
                      onClick={() => downloadPdf(r.id, r.filename)}
                    >
                      Télécharger PDF
                    </button>
                  </div>
                </div>

                {!isAdmin && r.feedback && (
                  <div className="feedback-box">
                    <b>Commentaire du tuteur{r.reviewer_name ? ` (${r.reviewer_name})` : ""} :</b> {r.feedback}
                  </div>
                )}

                {r.admin_feedback && (
                  <div className="feedback-box">
                    <b>Commentaire de l'administrateur{r.admin_reviewer_name ? ` (${r.admin_reviewer_name})` : ""} :</b> {r.admin_feedback}
                  </div>
                )}

                {(isTutor || isAdmin) && (
                  <div style={{ marginTop: 12 }}>
                    <textarea
                      placeholder={
                        isAdmin
                          ? "Ajouter ou modifier ton commentaire d'administrateur..."
                          : "Commentaires du tuteur et points à améliorer..."
                      }
                      value={draftValue}
                      onChange={(e) =>
                        setDrafts({ ...drafts, [r.id]: e.target.value })
                      }
                    />
                    <div className="row-btns" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn small"
                        onClick={() => handleReview(r, "valide")}
                      >
                        Valider le rapport
                      </button>
                      <button
                        type="button"
                        className="btn small danger"
                        onClick={() => handleReview(r, "a_ameliorer")}
                      >
                        Demander des améliorations
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
