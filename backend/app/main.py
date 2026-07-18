from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.db.session import engine
from backend.app.db import models
from backend.app.api import predict, transactions, admin

# Create all SQLite tables (idempotent)
models.Base.metadata.create_all(bind=engine)

# Seed default analyst accounts on first startup
try:
    from backend.app.db.seed import seed
    seed()
except Exception as _seed_err:
    import logging
    logging.getLogger(__name__).warning(f"Seed skipped: {_seed_err}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Intelligent UPI Fraud Detection & Risk Assessment Platform API",
    version="1.0"
)

# Enable CORS for frontend cross-origin requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API routers
# Both predict and transactions are mounted under /api/v1/transactions
app.include_router(
    predict.router,
    prefix=f"{settings.API_V1_STR}/transactions",
    tags=["Transactions Predict"]
)

app.include_router(
    transactions.router,
    prefix=f"{settings.API_V1_STR}/transactions",
    tags=["Transactions History"]
)

app.include_router(
    admin.router,
    prefix=f"{settings.API_V1_STR}/admin",
    tags=["Admin Analytics"]
)

@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "UPI Sentinel Real-Time API",
        "model_version": "v1"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=8000, reload=True)
