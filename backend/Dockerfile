FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy all repository code (so backend can resolve ml/features.py)
COPY . .

EXPOSE 8000

ENV PYTHONPATH=/app:/app/ml

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
