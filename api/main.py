import io
import os
from pathlib import Path
from typing import Dict, List

import numpy as np
import tensorflow as tf
from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from keras.layers import TFSMLayer
from PIL import Image

app = FastAPI()

# Class order must match the training notebook:
# ['Potato___Early_blight', 'Potato___Late_blight', 'Potato___healthy']
CLASS_NAMES: List[str] = [
    "Potato___Early_blight",
    "Potato___Late_blight",
    "Potato___healthy",
]

MODEL_VERSION = os.getenv("MODEL_VERSION", "4")
MODEL_PATH = Path(__file__).resolve().parent.parent / "saved_models" / MODEL_VERSION
if not MODEL_PATH.exists():
    raise RuntimeError(f"SavedModel not found at: {MODEL_PATH}")

# Load the model as an inference-only layer
MODEL = TFSMLayer(str(MODEL_PATH), call_endpoint="serving_default")

cors_origins_env = os.getenv("CORS_ALLOW_ORIGINS", "*")
cors_origins = ["*"] if cors_origins_env.strip() == "*" else [o.strip() for o in cors_origins_env.split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Define image preprocessing function
def preprocess_image(image_bytes):
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    image = image.resize((256, 256))  # Resize as per model input
    # Important:
    # The SavedModel already contains a `Rescaling(1.0/255)` layer (see training notebook).
    # So we must NOT divide by 255 again here, otherwise inputs become (x/255)/255.
    image_array = np.array(image, dtype=np.float32)  # Keep 0..255 range
    image_batch = np.expand_dims(image_array, axis=0)  # Add batch dimension
    return tf.convert_to_tensor(image_batch, dtype=tf.float32)

@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    try:
        image_bytes = await file.read()
        if not image_bytes:
            return JSONResponse(content={"error": "Empty file uploaded"}, status_code=400)

        img_batch = preprocess_image(image_bytes)

        # `TFSMLayer` can return either a Tensor or a dict of tensors
        model_output = MODEL(img_batch, training=False)
        if isinstance(model_output, dict):
            # Use the first (and usually only) output tensor from the SavedModel signature
            model_output = next(iter(model_output.values()))

        predictions = model_output.numpy()[0]  # shape: (3,)

        # Map output indices -> class names
        predicted_index = int(np.argmax(predictions))
        predicted_class = CLASS_NAMES[predicted_index]
        confidence = round(float(np.max(predictions) * 100), 2)  # percent

        probabilities_percent: Dict[str, float] = {
            CLASS_NAMES[i]: round(float(predictions[i] * 100), 4) for i in range(len(CLASS_NAMES))
        }

        return JSONResponse(
            content={
                "predicted_class": predicted_class,
                "confidence": confidence,
                "probabilities": probabilities_percent,  # percent per class
            }
        )
    except Exception as e:
        return JSONResponse(content={"error": str(e)}, status_code=500)


@app.get("/classes")
def classes():
    return {"classes": CLASS_NAMES}


@app.get("/health")
def health():
    return {"status": "ok", "model_version": MODEL_VERSION}
