"""
Seed script: creates all DB tables and inserts default analyst accounts.
Run once before starting the backend:
    python3 backend/app/db/seed.py
"""
import sys, os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')))

from passlib.context import CryptContext
from backend.app.db.session import engine, SessionLocal
from backend.app.db import models

pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")

SEED_ANALYSTS = [
    {"username": "analyst_1", "password": "securepass123", "role": "analyst"},
    {"username": "admin",     "password": "adminpass456",  "role": "admin"},
]

def seed():
    # Create all tables (idempotent)
    models.Base.metadata.create_all(bind=engine)
    print("[Seed] Tables created / verified.")

    db = SessionLocal()
    try:
        for analyst in SEED_ANALYSTS:
            exists = db.query(models.AdminUser).filter_by(username=analyst["username"]).first()
            if not exists:
                user = models.AdminUser(
                    username=analyst["username"],
                    password_hash=pwd_ctx.hash(analyst["password"]),
                    role=analyst["role"],
                )
                db.add(user)
                print(f"[Seed] Created analyst: {analyst['username']} (role={analyst['role']})")
            else:
                exists.password_hash = pwd_ctx.hash(analyst["password"])
                exists.role = analyst["role"]
                print(f"[Seed] Reset/verified analyst: {analyst['username']} (role={analyst['role']})")
        db.commit()
        print("[Seed] Done.")
    finally:
        db.close()

if __name__ == "__main__":
    seed()
