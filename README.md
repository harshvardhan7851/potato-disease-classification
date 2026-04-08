# Potato Disease Classification (CNN + FastAPI)

This project uses a TensorFlow/Keras CNN trained on the Potato dataset and served via a FastAPI API. A simple web UI is included to upload a leaf image and display the predicted disease.

## What you get

- `POST /predict` accepts an uploaded image (`multipart/form-data`) and returns:
  - `predicted_class` (one of `Potato___Early_blight`, `Potato___Late_blight`, `Potato___healthy`)
  - `confidence` (percentage)
  - `probabilities` (percentage per class)
- `GET /classes` to fetch the class list
- `GET /health` basic health endpoint

## Backend (FastAPI)

1. Install dependencies:
   - `pip install -r requirements.txt`
2. Start the API:
   - `uvicorn api.main:app --reload --port 8000`

Environment variables (optional):

- `MODEL_VERSION` (defaults to `4`) -> loads from `saved_models/<MODEL_VERSION>`
- `CORS_ALLOW_ORIGINS` (defaults to `*`) -> comma-separated list, or `*`

API request:

- `POST http://localhost:8000/predict`
- Form field name: `file`

## Frontend (simple website)

The UI lives in `website/`.

To run it locally, serve the folder with any static server (recommended):

- From project root:
  - `python -m http.server 5500`
  - Open: `http://localhost:5500/website/index.html`

If needed, you can point the UI to a different API URL:

- `website/index.html?api=http://localhost:8000`

