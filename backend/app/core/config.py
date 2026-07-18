import os
import json

class Settings:
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "UPI Sentinel Backend"
    
    # Paths — BASE_DIR is the project root (4 levels up from this file:
    #   config.py → core/ → app/ → backend/ → project root)
    BASE_DIR: str = os.path.dirname(
        os.path.dirname(
            os.path.dirname(
                os.path.dirname(os.path.abspath(__file__))
            )
        )
    )
    MODEL_DIR: str = os.environ.get("MODEL_DIR", os.path.join(BASE_DIR, "ml", "model_registry", "v1"))
    DATABASE_URL: str = os.environ.get("DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'upi_sentinel.db')}")
    
    def __init__(self):
        if self.DATABASE_URL.startswith("postgres://"):
            self.DATABASE_URL = self.DATABASE_URL.replace("postgres://", "postgresql://", 1)
    
    # Fallback threshold (will try to load from metadata.json)
    DEFAULT_THRESHOLD: float = 0.513478

settings = Settings()

# Try loading the dynamic threshold from metadata.json
metadata_path = os.path.join(settings.MODEL_DIR, "metadata.json")
if os.path.exists(metadata_path):
    try:
        with open(metadata_path, "r") as f:
            meta = json.load(f)
            if "default_threshold" in meta:
                settings.DEFAULT_THRESHOLD = float(meta["default_threshold"])
                print(f"[Config] Loaded dynamic threshold from metadata.json: {settings.DEFAULT_THRESHOLD:.6f}")
    except Exception as e:
        print(f"[Config] Failed to load threshold from metadata.json, using fallback: {e}")
