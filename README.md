# UPI Sentinel: Real-Time UPI Fraud Detection & Risk Assessment Platform

UPI Sentinel is a high-fidelity UPI payments simulator integrated with a real-time machine learning fraud detection engine. The platform pairs a React-based payer app with a FastAPI backend that scores transaction payloads on a trained XGBoost classifier and deterministic security rules.

---

## 1. System Architecture

```
                 +-----------------------------------+
                 |           React Client            |
                 |  (Payer UPI App + Admin Console)  |
                 +-----------------+-----------------+
                                   |
                                   | HTTP POST /api/v1/transactions/predict
                                   v
                 +-----------------+-----------------+
                 |          FastAPI Server           |
                 +--------+-----------------+--------+
                          |                 |
            +-------------v-----+     +-----v-------------+
            |    Rule Engine    |     |  ML Scoring Model |
            |  (Deterministic)  |     |   (Probabilistic) |
            +-------------+-----+     +-----+-------------+
                          |                 |
                          +--------+--------+
                                   | Combined Decision (ALLOW/REVIEW/BLOCK)
                                   v
                 +-----------------+-----------------+
                 |        SQLite DB Audit Log        |
                 +-----------------------------------+
```

### Decision Pipeline Heuristics
Transactions are assessed in parallel through two distinct pathways:
1. **Deterministic Rule Engine (`backend/app/core/rules.py`)**:
   - **Rule 1 (Odd-Hour High Spending)**: Flashes a `REVIEW` warning for any transaction between midnight and 5 AM that exceeds the 95th percentile amount for its category (calculated from historical reference data).
   - **Rule 2 (Velocity Cap)**: Automatically blocks (`BLOCK`) any sender initiating more than 3 transactions in under 2 minutes.
   - **Rule 3 (High-Value New Payee)**: Escalates to `REVIEW` for any cross-bank transaction exceeding ₹10,000 to a payee who has never successfully received funds from the sender before.
2. **XGBoost Classifier (`ml/train.py`)**:
   - Model is trained on the stratified `upi_transactions_2024.csv` dataset. It computes cyclical hour embeddings (`sin`/`cos`), category-specific Z-scores, cross-bank identifiers, and categorical target encodings.
   - Outputs a probability score. Low risk (`< 40%`) maps to `ALLOW`, moderate risk (`40% - 51.3%`) maps to `REVIEW`, and high risk (`>= 51.3%`) maps to `BLOCK`.

---

## 2. Setup & Execution

### Option A: Local Run (Recommended)
Make sure you have Node (v22+), Python (3.11+), and pip installed.

1. **Model Setup**:
   Ensure you run the training and evaluation first to compile model weights:
   ```bash
   # Train model on reference data
   python3 ml/train.py
   # Evaluate metrics and generate curves
   python3 ml/evaluate.py
   ```

2. **Start Python Backend**:
   ```bash
   # Add project root to path and run uvicorn
   PYTHONPATH=. uvicorn backend.app.main:app --port 8000 --reload
   ```
   The backend API will run on [http://localhost:8000](http://localhost:8000) (OpenAPI docs at `/docs`).

3. **Start React Frontend**:
   ```bash
   cd frontend
   npm run dev
   ```
   The application will run on [http://localhost:5173](http://localhost:5173).

### Option B: Docker Compose
Build and start both services in one command:
```bash
docker-compose up --build
```
The frontend is mapped to port `5173` and the backend to port `8000`.

---

## 3. Demo Simulation Guide (Test Scenarios)

Use the **Simulation Settings** panel on the "Send Money" screen to inject parameters that trigger specific backend decisions:

### Scenario A: ALLOW (Green Screen)
- **Inputs**: Amount = `₹500`, Category = `Grocery`, Sender Bank = `SBI`, Receiver Bank = `SBI`, Hour = `12 PM (Noon)`, Device = `Android`.
- **Outcome**: Evaluates as low risk (`ALLOW`). Instantly navigates to the green **Success** screen and deducts the amount from your balance.

### Scenario B: HELD FOR REVIEW (Orange Screen)
- **Inputs**: Amount = `₹5,000`, Category = `Grocery`, Sender Bank = `SBI`, Receiver Bank = `Axis` (Cross-bank), Hour = `1 AM` (Late Night), Device = `Android`.
- **Outcome**: Triggers the **Odd Hour High Spending** rule (since ₹5,000 exceeds the Grocery 95th percentile limit of ₹3,253). The transaction is held and routes to the **Held for Review** page.

### Scenario C: BLOCKED (Red Screen)
- **Inputs**: Amount = `₹35,000`, Category = `Shopping`, Sender Bank = `HDFC`, Receiver Bank = `Axis`, Hour = `2 AM`, Device = `Web` (High Fraud Channel).
- **Outcome**: The ML model assigns a high probability score due to the combination of the `Web` device channel, cross-bank transfer, and late-night hour. The transaction is rejected and routes to the **Blocked** screen detailing the risk reasons.

---

## 4. Retraining the Model

To retrain the model on updated transactional records, run:
```bash
python3 ml/train.py
python3 ml/evaluate.py
```
This updates the serialized preprocessor and model binaries inside `ml/model_registry/v1/`. The backend will automatically reload the new model parameters and decision threshold at startup.
