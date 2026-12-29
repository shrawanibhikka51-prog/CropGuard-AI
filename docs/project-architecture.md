# CropGuard AI – Project Architecture

## 1. Project Overview

CropGuard AI is an AI-powered crop disease detection and smart farming assistant designed to help identify possible crop diseases using leaf images.

## 2. System Architecture

```text
             FARMER / USER
                   |
                   v
            REACT FRONTEND
                   |
                   v
            FASTAPI BACKEND
                   |
                   v
          IMAGE PREPROCESSING
                   |
                   v
          TENSORFLOW AI MODEL
                   |
                   v
          DISEASE PREDICTION
                   |
                   v
        RESULTS AND CROP GUIDANCE
```

## 3. Technology Components

| Component | Technology |
|---|---|
| Frontend | React.js |
| Backend | Python, FastAPI |
| AI Model | TensorFlow, MobileNetV2 |
| Dataset | PlantVillage |
| Database | Supabase, PostgreSQL |
| Version Control | Git, GitHub |

## 4. Project Workflow

1. User opens the CropGuard AI website.
2. User selects a crop leaf image.
3. Frontend sends the image to the backend.
4. Backend validates the uploaded image.
5. AI model processes the image.
6. Model predicts a possible disease category.
7. Website displays the prediction and relevant guidance.

## 5. Current Development Status

- Frontend setup completed.
- Backend API setup completed.
- Image upload functionality completed.
- GitHub repository created.
- AI model training in progress.
- AI model integration pending.
- Database integration pending.
- Website deployment pending.

## 6. Future Enhancements

- Marathi and English support.
- User authentication.
- Prediction history.
- Weather-based farming alerts.
- Improved real-world image testing.
- Mobile application.

---

**Project:** CropGuard AI  
**Tagline:** Detect Early. Protect Crops. Empower Farmers.