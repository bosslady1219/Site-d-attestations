"""Enregistre dans la base de données l'email du responsable de stage (administrateur).

Usage, depuis le dossier backend :   python add_admin_email.py
Ensuite, la personne qui crée son compte sur le site avec cet email devient directement administratrice.
Si un compte existe déjà avec cet email, il devient administrateur tout de suite.
Le mot de passe n'est pas enregistré ici : il est choisi au moment de créer le compte sur le site.
"""
import sqlite3
import sys

import app  # crée la base et les tables si elles n'existent pas encore

OLD_DEFAULT_EMAIL = "admin@stage.local"  # ancien compte par défaut (mot de passe connu de tous)

email = input("Email du responsable de stage : ").strip().lower()
if "@" not in email:
    sys.exit("Email invalide.")

with sqlite3.connect(app.DB) as conn:
    conn.execute("INSERT OR IGNORE INTO admin_emails(email) VALUES(?)", (email,))
    promoted = conn.execute("UPDATE users SET role='admin', tutor_id=NULL WHERE email=?", (email,)).rowcount
    if email != OLD_DEFAULT_EMAIL:  # supprime l'ancien compte par défaut s'il existe
        conn.execute("DELETE FROM users WHERE email=? AND role='admin'", (OLD_DEFAULT_EMAIL,))

if promoted:
    print("Ce compte existait déjà : il est maintenant administrateur.")
else:
    print("Email enregistré. Crée maintenant ton compte sur le site avec cet email : tu seras directement administratrice.")
