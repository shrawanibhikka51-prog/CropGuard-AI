
import json
import numpy as np
import tensorflow as tf

from pathlib import Path
from io import BytesIO
from PIL import Image

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from disease_data import DISEASE_DATA


# Initialize FastAPI
app = FastAPI(
    title="CropGuard AI",
    description="AI-Powered Crop Disease Detection and Smart Farming Assistant",
    version="1.0.0"
)


# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173"
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Load Trained AI Model
BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "models" / "CropGuard_best.keras"
CLASS_PATH = BASE_DIR / "models" / "class_names.json"

model = tf.keras.models.load_model(MODEL_PATH)

with open(CLASS_PATH, "r", encoding="utf-8") as file:
    class_names = json.load(file)


# Home API
@app.get("/")
def home():
    return {
        "message": "Welcome to CropGuard AI!",
        "status": "Backend is running successfully"
    }


# Health Check API
@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "model_loaded": True
    }


# Image Upload and Disease Prediction API
@app.post("/upload-image")
async def upload_image(file: UploadFile = File(...)):

    allowed_types = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ]

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are allowed."
        )

    image_data = await file.read()

    if len(image_data) == 0:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty."
        )

    if len(image_data) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="Image size must be less than 5 MB."
        )

    try:
        # Read and preprocess image
        image = Image.open(
            BytesIO(image_data)
        ).convert("RGB")

        image = image.resize((224, 224))

        image_array = np.array(
            image,
            dtype=np.float32
        )

        # MobileNetV2 preprocessing
        image_array = tf.keras.applications.mobilenet_v2.preprocess_input(
            image_array
        )

        image_array = np.expand_dims(
            image_array,
            axis=0
        )

        # Predict disease
        predictions = model.predict(
            image_array,
            verbose=0
        )

        predicted_index = int(
            np.argmax(predictions[0])
        )

        confidence = (
            float(predictions[0][predicted_index]) * 100
        )

        predicted_class = class_names[predicted_index]

        # Find disease information
        disease_info = DISEASE_DATA.get(
            predicted_class
        )

        return {
            "message": "Crop disease prediction completed!",
            "filename": file.filename,
            "predicted_class": predicted_class,
            "confidence": round(confidence, 2),
            "disease_information": disease_info,
            "status": "success",
            "disclaimer": (
                "AI prediction is advisory and should be confirmed "
                "by an agricultural expert."
            )
        }

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Image processing failed: {str(error)}"
        )


# Get All Disease Information API
@app.get("/diseases")
def get_all_diseases():
    return {
        "total_diseases": len(DISEASE_DATA),
        "diseases": DISEASE_DATA
    }


# Get Specific Disease Information API
@app.get("/diseases/{disease_name}")
def get_disease_details(disease_name: str):

    if disease_name not in DISEASE_DATA:
        raise HTTPException(
            status_code=404,
            detail="Disease information not found."
        )

    return DISEASE_DATA[disease_name]
