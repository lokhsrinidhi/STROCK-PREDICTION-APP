Registration Guide

1) Start the app locally:

   python app.py

2) Open the register page in your browser:

   http://localhost:8000/register

3) Fill in a name, email and password (min 8 chars) and submit.

4) Login and view users:

   - Login at: `http://localhost:8000/login` with your registered email and password.
   - After login, visit `http://localhost:8000/users` to see all registered users and their most recent prediction (color coded).

5) Verify data stored in SQLite DB:

   - The DB file is created at `data/app.db`.
   - Inspect it using the `sqlite3` command-line tool:

     sqlite3 data/app.db "SELECT id, name, email, created_at FROM users;"
     sqlite3 data/app.db "SELECT * FROM predictions ORDER BY created_at DESC LIMIT 10;"

Notes
- Passwords are hashed using Werkzeug's `generate_password_hash`.
- Login sets a session for keeping you signed in; predictions made while logged in are stored in `predictions` table.
- For production, add HTTPS, strong password policies, email verification, and use a proper DB server (Postgres/MySQL) or Flask-SQLAlchemy with migrations.