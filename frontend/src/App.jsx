
import { useState, useEffect } from 'react'
import { jsPDF } from 'jspdf'
import heroImg from './assets/hero.webp'

function App() {
  const [selectedImage, setSelectedImage] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [fileName, setFileName] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)
  const [error, setError] = useState('')

  // Prediction History
  const [predictionHistory, setPredictionHistory] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem('cropguard_history')
      ) || []
    } catch {
      return []
    }
  })

  // Save history in browser
  useEffect(() => {
    localStorage.setItem(
      'cropguard_history',
      JSON.stringify(predictionHistory)
    )
  }, [predictionHistory])

  // Select Image
  const handleImageChange = (event) => {
    const file = event.target.files[0]

    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG or WEBP image.')
      event.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must be less than 5 MB.')
      event.target.value = ''
      return
    }

    if (selectedImage) {
      URL.revokeObjectURL(selectedImage)
    }

    setSelectedImage(URL.createObjectURL(file))
    setSelectedFile(file)
    setFileName(file.name)
    setUploadResult(null)
    setError('')

    event.target.value = ''
  }

  // Remove Image
  const removeImage = () => {
    if (selectedImage) {
      URL.revokeObjectURL(selectedImage)
    }

    setSelectedImage(null)
    setSelectedFile(null)
    setFileName('')
    setUploadResult(null)
    setError('')
  }

  // Upload Image and Get Prediction
  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a crop image first.')
      return
    }

    setLoading(true)
    setError('')
    setUploadResult(null)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const response = await fetch(
        'http://127.0.0.1:8001/upload-image',
        {
          method: 'POST',
          body: formData
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Prediction failed.')
      }

      setUploadResult(data)

      // Save Prediction to History
      const newPrediction = {
        id: Date.now(),
        fileName: selectedFile.name,
        predictedClass: data.predicted_class || 'Unknown',
        confidence: data.confidence ?? 0,
        crop: data.disease_information?.crop || '',
        disease: data.disease_information?.disease || '',
        date: new Date().toLocaleString()
      }

      setPredictionHistory(previousHistory => [
        newPrediction,
        ...previousHistory
      ])

    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Cannot connect to backend. Please make sure the backend server is running.'
          : err.message
      )
    } finally {
      setLoading(false)
    }
  }

  // Format Class Name
  const formatClassName = (name) => {
    if (!name) return 'Unknown'

    return name
      .split('___')
      .map(part =>
        part
          .replaceAll('_', ' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .join(' - ')
  }

  // Clear History
  const clearHistory = () => {
    if (
      window.confirm(
        'Are you sure you want to clear all prediction history?'
      )
    ) {
      setPredictionHistory([])
    }
  }

  // Download PDF Report
  const downloadPDF = () => {
    if (!uploadResult) return

    const doc = new jsPDF()
    const info = uploadResult.disease_information

    const crop = info?.crop || 'Unknown'
    const disease = info?.disease ||
      formatClassName(uploadResult.predicted_class)

    const symptoms = info?.symptoms || []
    const prevention = info?.prevention || []

    let y = 20

    // Header
    doc.setFontSize(23)
    doc.setTextColor(22, 101, 52)
    doc.text('CropGuard AI', 20, y)

    y += 12

    doc.setFontSize(12)
    doc.setTextColor(80, 80, 80)
    doc.text('AI Crop Disease Detection Report', 20, y)

    y += 12

    doc.setDrawColor(22, 163, 74)
    doc.line(20, y, 190, y)

    y += 15

    // Prediction Details
    doc.setFontSize(15)
    doc.setTextColor(0, 0, 0)
    doc.text('Prediction Details', 20, y)

    y += 10

    doc.setFontSize(11)

    const details = [
      `Crop: ${crop}`,
      `Predicted Disease: ${disease}`,
      `Model Confidence: ${uploadResult.confidence}%`,
      `Report Date: ${new Date().toLocaleString()}`,
      `Image Name: ${fileName}`
    ]

    details.forEach(detail => {
      doc.text(detail, 20, y)
      y += 8
    })

    // Helper for PDF sections
    const addSection = (heading, items) => {
      if (y > 260) {
        doc.addPage()
        y = 20
      }

      y += 8

      doc.setFontSize(15)
      doc.setTextColor(22, 101, 52)
      doc.text(heading, 20, y)

      y += 10

      doc.setFontSize(11)
      doc.setTextColor(50, 50, 50)

      if (!items.length) {
        doc.text('Information not available.', 20, y)
        y += 8
        return
      }

      items.forEach(item => {
        const lines = doc.splitTextToSize(`- ${item}`, 165)
        const requiredHeight = lines.length * 7

        if (y + requiredHeight > 275) {
          doc.addPage()
          y = 20
        }

        doc.text(lines, 20, y)
        y += requiredHeight + 2
      })
    }

    addSection('Symptoms', symptoms)
    addSection('Prevention Methods', prevention)

    // Disclaimer
    if (y > 260) {
      doc.addPage()
      y = 20
    }

    y += 10

    doc.setFontSize(10)
    doc.setTextColor(160, 90, 0)

    const disclaimer =
      'Disclaimer: AI predictions are informational and may not always be accurate. Consult an agricultural expert before making crop-treatment decisions.'

    const disclaimerLines = doc.splitTextToSize(disclaimer, 165)
    doc.text(disclaimerLines, 20, y)

    // Footer on every page
    const totalPages = doc.internal.getNumberOfPages()

    for (let page = 1; page <= totalPages; page++) {
      doc.setPage(page)
      doc.setFontSize(9)
      doc.setTextColor(120, 120, 120)
      doc.text(
        `CropGuard AI | Page ${page} of ${totalPages}`,
        105,
        290,
        { align: 'center' }
      )
    }

    doc.save('CropGuard_AI_Report.pdf')
  }

  const diseaseInfo = uploadResult?.disease_information

  return (
    <div className="min-h-screen bg-green-50 text-gray-800">

      {/* Navbar */}
      <nav className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-4 px-6 md:px-12 py-5 bg-white shadow-sm">

        <h1 className="text-2xl font-bold text-green-700">
          🌱 CropGuard AI
        </h1>

        <div className="flex flex-wrap gap-5 items-center text-sm md:text-base">
          <a href="#home" className="hover:text-green-600">Home</a>
          <a href="#features" className="hover:text-green-600">Features</a>
          <a href="#upload" className="hover:text-green-600">Upload</a>
          <a href="#history" className="hover:text-green-600">History</a>
          <a href="#about" className="hover:text-green-600">About</a>

          <a
            href="#upload"
            className="bg-green-700 hover:bg-green-800 text-white px-5 py-2 rounded-lg"
          >
            Get Started
          </a>
        </div>

      </nav>

      {/* Hero Section */}
      <main
        id="home"
        className="max-w-7xl mx-auto px-6 md:px-12 py-16 md:py-24 flex flex-col md:flex-row items-center gap-12"
      >

        <div className="flex-1">

          <p className="text-green-700 font-bold tracking-wider mb-5">
            AI-POWERED SMART FARMING ASSISTANT
          </p>

          <h2 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
            Protect Your Crops With
            <span className="text-green-700">
              {' '}Artificial Intelligence.
            </span>
          </h2>

          <p className="text-lg text-gray-600 leading-relaxed mb-8">
            Detect possible crop diseases early using AI-powered leaf
            image analysis and get helpful farming guidance.
            Make smarter decisions for healthier crops.
          </p>

          <a
            href="#upload"
            className="inline-block bg-green-700 hover:bg-green-800 text-white px-8 py-4 rounded-xl font-semibold shadow-lg transition"
          >
            Explore CropGuard AI →
          </a>

          <div className="flex flex-wrap gap-6 mt-10 text-sm text-gray-600">
            <span>🌿 Smart Farming</span>
            <span>🔬 AI Technology</span>
            <span>🌍 Farmer Support</span>
          </div>

        </div>

        <div className="flex-1 w-full">

          <div className="relative">

            <img
              src={heroImg}
              alt="Healthy green crop leaves in a farm"
              className="w-full h-[320px] md:h-[480px] object-cover rounded-3xl shadow-2xl"
            />

            <div className="absolute bottom-5 left-5 right-5 bg-white/90 backdrop-blur-sm p-4 rounded-xl shadow-lg">
              <p className="text-green-800 font-bold">
                🌱 Healthy Crops, Better Future
              </p>

              <p className="text-sm text-gray-600">
                Technology supporting smarter agriculture.
              </p>
            </div>

          </div>

        </div>

      </main>

      {/* Features Section */}
      <section id="features" className="bg-white py-20 px-6 md:px-12">

        <div className="max-w-7xl mx-auto">

          <div className="text-center mb-14">

            <p className="text-green-700 font-semibold mb-3">
              WHAT WE OFFER
            </p>

            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Our Smart Features
            </h2>

            <p className="text-gray-600 max-w-2xl mx-auto">
              Helping farmers make informed crop-care decisions
              with the power of artificial intelligence.
            </p>

          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">

            <div className="p-8 rounded-2xl bg-green-50 hover:shadow-xl transition">
              <div className="text-5xl mb-5">🔬</div>

              <h3 className="text-xl font-bold mb-3">
                Disease Detection
              </h3>

              <p className="text-gray-600 leading-relaxed">
                Upload a crop leaf image to get an AI-generated
                prediction of possible crop diseases.
              </p>
            </div>

            <div className="p-8 rounded-2xl bg-green-50 hover:shadow-xl transition">
              <div className="text-5xl mb-5">🌿</div>

              <h3 className="text-xl font-bold mb-3">
                Crop Guidance
              </h3>

              <p className="text-gray-600 leading-relaxed">
                Understand possible symptoms and learn about
                preventive crop-care practices.
              </p>
            </div>

            <div className="p-8 rounded-2xl bg-green-50 hover:shadow-xl transition">
              <div className="text-5xl mb-5">🌍</div>

              <h3 className="text-xl font-bold mb-3">
                Multilingual Support
              </h3>

              <p className="text-gray-600 leading-relaxed">
                Access farming information in Marathi and English
                for easier understanding.
              </p>
            </div>

          </div>

        </div>

      </section>

      {/* Upload Section */}
      <section id="upload" className="bg-green-50 py-20 px-6 md:px-12">

        <div className="max-w-4xl mx-auto text-center">

          <p className="text-green-700 font-semibold mb-3">
            AI CROP DISEASE DETECTION
          </p>

          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Upload Your Crop Image
          </h2>

          <p className="text-gray-600 mb-10 max-w-2xl mx-auto">
            Select a clear image of a crop leaf to get started
            with AI-based disease detection.
          </p>

          <div className="border-2 border-dashed border-green-400 bg-white rounded-3xl p-8 md:p-12 shadow-sm">

            {selectedImage ? (

              <div className="mb-6">

                <img
                  src={selectedImage}
                  alt="Selected crop leaf preview"
                  className="mx-auto max-h-80 max-w-full rounded-xl object-contain shadow-md"
                />

                <p className="text-green-800 font-semibold mt-5">
                  ✓ Image Selected Successfully!
                </p>

                <p className="text-sm text-gray-500 mt-2 break-all">
                  {fileName}
                </p>

              </div>

            ) : (

              <div>
                <div className="text-6xl mb-5">📸</div>

                <h3 className="text-xl font-bold mb-3">
                  Choose Your Crop Image
                </h3>

                <p className="text-gray-500 mb-6">
                  Upload a clear picture of a crop leaf.
                </p>
              </div>

            )}

            <label className="inline-block cursor-pointer bg-green-700 hover:bg-green-800 text-white px-8 py-3 rounded-xl font-semibold transition">

              {selectedImage ? 'Choose Another Image' : 'Choose Image'}

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="hidden"
              />

            </label>

            {selectedImage && (
              <>

                <button
                  type="button"
                  onClick={removeImage}
                  className="block mx-auto mt-5 text-red-600 hover:text-red-800 font-medium"
                >
                  Remove Image
                </button>

                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={loading}
                  className="mt-6 block mx-auto bg-green-700 hover:bg-green-800 disabled:bg-gray-400 text-white px-10 py-3 rounded-xl font-semibold shadow-md transition"
                >
                  {loading ? 'Analyzing Image...' : '🔬 Detect Disease'}
                </button>

              </>
            )}

            {/* Error */}
            {error && (
              <div className="mt-6 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">
                {error}
              </div>
            )}

            {/* Prediction Result */}
            {uploadResult && (
              <div className="mt-8 bg-green-50 border border-green-200 rounded-2xl p-6 text-left">

                <div className="flex flex-wrap justify-between items-center gap-3 mb-5">

                  <h3 className="text-xl font-bold text-green-800">
                    🌱 AI Prediction Result
                  </h3>

                  <span className="bg-green-200 text-green-800 px-3 py-1 rounded-full text-sm font-semibold">
                    Prediction Successful
                  </span>

                </div>

                <div className="bg-white rounded-xl p-5 mb-5">

                  <p className="text-gray-500 text-sm mb-2">
                    Predicted Crop Disease
                  </p>

                  <h4 className="text-2xl font-bold text-green-800">
                    {diseaseInfo?.crop || formatClassName(uploadResult.predicted_class)}
                    {diseaseInfo?.disease
                      ? ` - ${diseaseInfo.disease}`
                      : ''}
                  </h4>

                  <p className="text-sm text-gray-500 mt-2">
                    Class: {uploadResult.predicted_class}
                  </p>

                </div>

                {/* Confidence */}
                <div className="bg-white rounded-xl p-5 mb-5">

                  <div className="flex justify-between items-center mb-3">

                    <span className="font-semibold text-gray-700">
                      Model Confidence
                    </span>

                    <span className="text-xl font-bold text-green-700">
                      {uploadResult.confidence}%
                    </span>

                  </div>

                  <div className="w-full bg-gray-200 rounded-full h-3">

                    <div
                      className="bg-green-600 h-3 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, Number(uploadResult.confidence) || 0)
                        )}%`
                      }}
                    />

                  </div>

                </div>

                {/* Symptoms */}
                {diseaseInfo ? (
                  <>

                    <div className="bg-white rounded-xl p-5 mb-5">

                      <h4 className="text-lg font-bold text-green-800 mb-3">
                        🔍 Symptoms
                      </h4>

                      <ul className="list-disc pl-5 space-y-2 text-gray-700">
                        {diseaseInfo.symptoms?.map((symptom, index) => (
                          <li key={index}>{symptom}</li>
                        ))}
                      </ul>

                    </div>

                    {/* Prevention */}
                    <div className="bg-white rounded-xl p-5 mb-5">

                      <h4 className="text-lg font-bold text-green-800 mb-3">
                        🌿 Prevention Methods
                      </h4>

                      <ul className="list-disc pl-5 space-y-2 text-gray-700">
                        {diseaseInfo.prevention?.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ul>

                    </div>

                  </>
                ) : (
                  <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-4">
                    Additional disease information is not available yet.
                  </div>
                )}

                {/* Disclaimer */}
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-4 text-sm">
                  ⚠️ {uploadResult.disclaimer ||
                    'This AI prediction is for informational purposes. Confirm the result with an agricultural expert before making crop-treatment decisions.'}
                </div>

                {/* PDF Download Button */}
                <button
                  type="button"
                  onClick={downloadPDF}
                  className="mt-5 bg-green-700 hover:bg-green-800 text-white px-6 py-3 rounded-xl font-semibold transition"
                >
                  📄 Download PDF Report
                </button>

              </div>
            )}

          </div>

          <div className="mt-6 text-sm text-gray-500">
            Supported formats: JPG, JPEG, PNG and WEBP.
            Maximum size: 5 MB.
          </div>

        </div>

      </section>

      {/* Prediction History */}
      <section id="history" className="bg-white py-20 px-6 md:px-12">

        <div className="max-w-5xl mx-auto">

          <div className="text-center mb-10">

            <p className="text-green-700 font-semibold mb-3">
              YOUR PREVIOUS RESULTS
            </p>

            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              📋 Prediction History
            </h2>

            <p className="text-gray-600">
              View your previously analyzed crop images and AI predictions.
            </p>

          </div>

          <div className="flex flex-wrap justify-between items-center gap-4 mb-6">

            <p className="text-gray-600 font-medium">
              Total Predictions: {predictionHistory.length}
            </p>

            {predictionHistory.length > 0 && (
              <button
                onClick={clearHistory}
                className="bg-red-100 hover:bg-red-200 text-red-700 px-5 py-2 rounded-lg font-semibold transition"
              >
                🗑 Clear History
              </button>
            )}

          </div>

          {predictionHistory.length === 0 ? (

            <div className="bg-green-50 rounded-2xl p-10 text-center border border-green-100">

              <div className="text-5xl mb-4">🌱</div>

              <h3 className="text-xl font-bold text-green-800 mb-2">
                No Prediction History Yet
              </h3>

              <p className="text-gray-600 mb-5">
                Upload a crop image and detect a disease to see your history here.
              </p>

              <a
                href="#upload"
                className="inline-block bg-green-700 hover:bg-green-800 text-white px-6 py-3 rounded-lg font-semibold"
              >
                Upload Crop Image
              </a>

            </div>

          ) : (

            <div className="space-y-4">

              {predictionHistory.map(item => (

                <div
                  key={item.id}
                  className="bg-green-50 border border-green-100 rounded-xl p-5 hover:shadow-md transition"
                >

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">

                    <div className="flex-1">

                      <p className="text-xs text-gray-500 mb-2">
                        {item.date}
                      </p>

                      <h3 className="text-lg font-bold text-green-800">
                        🌿 {item.crop && item.disease
                          ? `${item.crop} - ${item.disease}`
                          : formatClassName(item.predictedClass)}
                      </h3>

                      <p className="text-sm text-gray-600 mt-2">
                        File: {item.fileName}
                      </p>

                      <p className="text-sm text-gray-600 mt-1">
                        Class: {item.predictedClass}
                      </p>

                    </div>

                    <div className="bg-white rounded-xl px-5 py-3 text-center">

                      <p className="text-xs text-gray-500 mb-1">
                        Model Confidence
                      </p>

                      <p className="text-xl font-bold text-green-700">
                        {item.confidence}%
                      </p>

                    </div>

                  </div>

                </div>

              ))}

            </div>

          )}

        </div>

      </section>

      {/* About Section */}
      <section id="about" className="bg-green-100 py-20 px-6 md:px-12">

        <div className="max-w-5xl mx-auto text-center">

          <p className="text-green-700 font-semibold mb-3">
            ABOUT OUR PROJECT
          </p>

          <h2 className="text-3xl md:text-4xl font-bold mb-6">
            Technology for Better Farming
          </h2>

          <p className="text-gray-700 text-lg leading-relaxed">
            CropGuard AI is an AI-powered smart farming assistant
            designed to help farmers identify possible crop diseases
            through leaf image analysis and access useful crop-care
            information.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-10 text-left">

            <div className="bg-white p-6 rounded-xl shadow-sm">

              <h3 className="font-bold text-lg text-green-800 mb-2">
                🎯 Our Mission
              </h3>

              <p className="text-gray-600">
                Support farmers with accessible technology
                and useful agricultural information.
              </p>

            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm">

              <h3 className="font-bold text-lg text-green-800 mb-2">
                💡 Our Vision
              </h3>

              <p className="text-gray-600">
                Encourage smarter farming through
                artificial intelligence.
              </p>

            </div>

          </div>

        </div>

      </section>

      {/* Footer */}
      <footer className="bg-green-950 text-white text-center py-10 px-6">

        <h3 className="text-2xl font-bold mb-3">
          🌱 CropGuard AI
        </h3>

        <p className="text-green-200">
          Detect Early. Protect Crops. Empower Farmers.
        </p>

        <p className="text-sm text-green-300 mt-6 max-w-2xl mx-auto">
          AI predictions are informational and may not always be accurate.
          Consult an agricultural expert before making important
          crop-treatment decisions.
        </p>

        <div className="border-t border-green-800 mt-8 pt-6 text-sm text-green-300">
          © 2026 CropGuard AI. All Rights Reserved.
        </div>

      </footer>

    </div>
  )
}

export default App
