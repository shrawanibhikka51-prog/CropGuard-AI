
import { useState, useEffect } from 'react'
import { jsPDF } from 'jspdf'
import heroImg from './assets/hero.webp'
import { supabase } from './supabase'

function App() {
  const [selectedImage, setSelectedImage] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [fileName, setFileName] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)
  const [error, setError] = useState('')

  // Authentication
  const [user, setUser] = useState(null)
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authMode, setAuthMode] = useState('login')
  const [authMessage, setAuthMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(false)

  // Prediction History
  const [predictionHistory, setPredictionHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Restore Supabase Session
  useEffect(() => {
    let isMounted = true

    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession()

      if (error) {
        setAuthMessage(error.message)
        return
      }

      if (isMounted) {
        setUser(data.session?.user ?? null)
      }
    }

    loadSession()

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Signup
  const handleSignUp = async (event) => {
    event.preventDefault()
    setAuthLoading(true)
    setAuthMessage('')

    try {
      const { data, error } = await supabase.auth.signUp({
        email: authEmail.trim(),
        password: authPassword
      })

      if (error) throw error

      if (data.session) {
        setAuthMessage('Account created successfully!')
      } else {
        setAuthMessage(
          'Account created. Please verify your email before login.'
        )
      }

      setAuthPassword('')
    } catch (err) {
      setAuthMessage(err.message || 'Signup failed.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Login
  const handleSignIn = async (event) => {
    event.preventDefault()
    setAuthLoading(true)
    setAuthMessage('')

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail.trim(),
        password: authPassword
      })

      if (error) throw error

      setUser(data.user)
      setAuthMessage('Login successful!')
      setAuthPassword('')
    } catch (err) {
      setAuthMessage(err.message || 'Login failed.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Logout
  const handleSignOut = async () => {
    setAuthLoading(true)

    try {
      const { error } = await supabase.auth.signOut()

      if (error) throw error

      setUser(null)
      setPredictionHistory([])
      setUploadResult(null)
      setAuthMessage('')
    } catch (err) {
      setAuthMessage(err.message || 'Logout failed.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Fetch Prediction History from Supabase
  useEffect(() => {
    const fetchPredictionHistory = async () => {
      if (!user) {
        setPredictionHistory([])
        return
      }

      setHistoryLoading(true)

      const { data, error } = await supabase
        .from('predictions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) {
        console.error(error.message)
        setError('Could not load history: ' + error.message)
        setPredictionHistory([])
      } else {
        setPredictionHistory(
          (data || []).map(item => ({
            id: item.id,
            fileName: item.image_name,
            predictedClass: item.predicted_class,
            confidence: item.confidence,
            crop: item.crop || '',
            disease: item.disease || '',
            date: item.created_at
              ? new Date(item.created_at).toLocaleString()
              : ''
          }))
        )
      }

      setHistoryLoading(false)
    }

    fetchPredictionHistory()
  }, [user])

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

  // AI Prediction and Supabase Save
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
        '`${import.meta.env.VITE_API_URL}/upload-image`',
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

      const predictionRecord = {
        user_id: user.id,
        image_name: selectedFile.name,
        predicted_class: data.predicted_class || 'Unknown',
        confidence: data.confidence ?? 0,
        crop: data.disease_information?.crop || null,
        disease: data.disease_information?.disease || null
      }

      const {
        data: savedPrediction,
        error: saveError
      } = await supabase
        .from('predictions')
        .insert([predictionRecord])
        .select()
        .single()

      if (saveError) {
        throw new Error(
          'Prediction completed, but history could not be saved: ' +
          saveError.message
        )
      }

      const newPrediction = {
        id: savedPrediction.id,
        fileName: savedPrediction.image_name,
        predictedClass: savedPrediction.predicted_class,
        confidence: savedPrediction.confidence,
        crop: savedPrediction.crop || '',
        disease: savedPrediction.disease || '',
        date: savedPrediction.created_at
          ? new Date(savedPrediction.created_at).toLocaleString()
          : new Date().toLocaleString()
      }

      setPredictionHistory(previous => [
        newPrediction,
        ...previous
      ])

    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Cannot connect to backend. Please check your backend server.'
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
  const clearHistory = async () => {
    if (!user) return

    if (
      window.confirm(
        'Are you sure you want to clear all prediction history?'
      )
    ) {
      const { error } = await supabase
        .from('predictions')
        .delete()
        .eq('user_id', user.id)

      if (error) {
        setError('Could not clear history: ' + error.message)
        return
      }

      setPredictionHistory([])
    }
  }

  // PDF Report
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
        doc.text('No information available.', 20, y)
        y += 8
        return
      }

      items.forEach(item => {
        const lines = doc.splitTextToSize(`• ${item}`, 170)

        if (y + lines.length * 6 > 275) {
          doc.addPage()
          y = 20
        }

        doc.text(lines, 20, y)
        y += lines.length * 6 + 2
      })
    }

    addSection('Symptoms', symptoms)
    addSection('Prevention and Care', prevention)

    if (y > 250) {
      doc.addPage()
      y = 20
    }

    y += 10

    doc.setFontSize(13)
    doc.setTextColor(180, 83, 9)
    doc.text('Disclaimer', 20, y)

    y += 8

    doc.setFontSize(10)
    doc.setTextColor(80, 80, 80)

    const disclaimer = doc.splitTextToSize(
      'This report is generated by an AI model and is intended for informational purposes only. Predictions may not always be accurate. Consult an agricultural expert before making important crop-treatment decisions.',
      170
    )

    doc.text(disclaimer, 20, y)

    const pageCount = doc.internal.getNumberOfPages()

    for (let page = 1; page <= pageCount; page++) {
      doc.setPage(page)
      doc.setFontSize(9)
      doc.setTextColor(120, 120, 120)

      doc.text(
        `CropGuard AI | Page ${page} of ${pageCount}`,
        105,
        290,
        { align: 'center' }
      )
    }

    doc.save('CropGuard_AI_Report.pdf')
  }

  // Dashboard Analytics
  const totalPredictions = predictionHistory.length

  const healthyPredictions = predictionHistory.filter(item =>
    item.predictedClass?.toLowerCase().includes('healthy')
  ).length

  const diseasePredictions =
    totalPredictions - healthyPredictions

  const averageConfidence =
    totalPredictions > 0
      ? (
          predictionHistory.reduce(
            (total, item) =>
              total + (Number(item.confidence) || 0),
            0
          ) / totalPredictions
        ).toFixed(1)
      : '0.0'

  // Login / Signup Page
  if (!user) {
    return (
      <div className="min-h-screen bg-green-100 flex flex-col items-center justify-center px-5 py-10">

        <h1 className="text-3xl font-bold text-green-800 mb-8">
          🌱 CropGuard AI
        </h1>

        <section className="w-full max-w-xl bg-white rounded-2xl shadow-xl p-6 sm:p-10">

          <h2 className="text-2xl font-bold text-green-800 text-center mb-2">
            {authMode === 'login'
              ? 'Login to CropGuard AI'
              : 'Create an Account'}
          </h2>

          <p className="text-sm text-gray-500 text-center mb-5">
            Sign in or create an account to use CropGuard AI.
          </p>

          <form
            onSubmit={
              authMode === 'login'
                ? handleSignIn
                : handleSignUp
            }
            className="space-y-4"
          >

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Email Address
              </label>

              <input
                type="email"
                value={authEmail}
                onChange={e => setAuthEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="Enter your email"
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Password
              </label>

              <input
                type="password"
                value={authPassword}
                onChange={e => setAuthPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={
                  authMode === 'login'
                    ? 'current-password'
                    : 'new-password'
                }
                placeholder="Enter your password"
                className="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white py-3 rounded-lg font-bold transition"
            >
              {authLoading
                ? 'Please wait...'
                : authMode === 'login'
                  ? 'Login'
                  : 'Create Account'}
            </button>

          </form>

          {authMessage && (
            <p className="mt-4 text-center text-sm text-green-700">
              {authMessage}
            </p>
          )}

          <div className="text-center mt-6">

            <p className="text-gray-600 text-sm">
              {authMode === 'login'
                ? "Don't have an account?"
                : 'Already have an account?'}
            </p>

            <button
              type="button"
              onClick={() => {
                setAuthMode(
                  authMode === 'login' ? 'signup' : 'login'
                )
                setAuthMessage('')
              }}
              className="text-green-700 font-bold hover:underline mt-2"
            >
              {authMode === 'login'
                ? 'Create New Account'
                : 'Login Instead'}
            </button>

          </div>

        </section>

        <p className="text-green-800 text-sm mt-8 text-center max-w-md">
          AI-powered crop disease detection to help farmers identify
          plant diseases and protect their crops.
        </p>

      </div>
    )
  }

  const diseaseInfo = uploadResult?.disease_information

  return (
    <div className="min-h-screen bg-green-50 text-gray-800">

      {/* Navbar */}
      <nav className="bg-green-950 text-white sticky top-0 z-50 shadow-lg">

        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap justify-between items-center gap-4">

          <a href="#home" className="text-2xl font-bold text-green-300">
            🌱 CropGuard AI
          </a>

          <div className="flex flex-wrap items-center gap-5 text-sm font-medium">

            <a href="#home" className="hover:text-green-300">Home</a>
            <a href="#dashboard" className="hover:text-green-300">Dashboard</a>
            <a href="#features" className="hover:text-green-300">Features</a>
            <a href="#upload" className="hover:text-green-300">Upload</a>
            <a href="#history" className="hover:text-green-300">History</a>
            <a href="#about" className="hover:text-green-300">About</a>

            <span className="text-green-300 hidden md:inline">
              {user.email}
            </span>

            <button
              onClick={handleSignOut}
              disabled={authLoading}
              className="bg-red-500 hover:bg-red-600 disabled:opacity-60 px-4 py-2 rounded-lg transition"
            >
              {authLoading ? 'Please wait...' : 'Logout'}
            </button>

          </div>
        </div>
      </nav>

      {/* Hero */}
      <section
        id="home"
        className="relative min-h-[600px] flex items-center"
        style={{
          backgroundImage: `linear-gradient(rgba(0,40,10,0.72), rgba(0,40,10,0.72)), url(${heroImg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      >

        <div className="max-w-7xl mx-auto px-6 py-24 text-white">

          <div className="max-w-3xl">

            <p className="text-green-300 font-bold tracking-widest mb-5">
              SMART AGRICULTURE • AI TECHNOLOGY
            </p>

            <h1 className="text-4xl md:text-6xl font-extrabold leading-tight mb-6">
              Protect Your Crops with
              <span className="text-green-300"> Artificial Intelligence</span>
            </h1>

            <p className="text-lg md:text-xl text-green-100 leading-relaxed mb-8">
              Detect crop diseases early using AI-powered image
              recognition. Upload a plant image and get useful
              information about possible diseases and prevention.
            </p>

            <div className="flex flex-wrap gap-4">

              <a
                href="#upload"
                className="bg-green-500 hover:bg-green-600 text-white px-8 py-4 rounded-xl font-bold shadow-lg transition"
              >
                Detect Crop Disease →
              </a>

              <a
                href="#about"
                className="border border-white hover:bg-white hover:text-green-900 px-8 py-4 rounded-xl font-bold transition"
              >
                Learn More
              </a>

            </div>

          </div>
        </div>
      </section>

      {/* Dashboard Analytics */}
      <section
        id="dashboard"
        className="py-16 px-6 md:px-12 bg-white"
      >

        <div className="max-w-7xl mx-auto">

          <div className="mb-10">

            <p className="text-green-700 font-bold tracking-widest mb-2">
              YOUR OVERVIEW
            </p>

            <h2 className="text-3xl md:text-4xl font-bold text-green-950">
              Analytics Dashboard
            </h2>

            <p className="text-gray-500 mt-2">
              Track your crop disease detection activity.
            </p>

          </div>

          {historyLoading ? (

            <div className="bg-green-50 rounded-2xl p-10 text-center">
              <p className="text-green-800 font-semibold">
                Loading dashboard analytics...
              </p>
            </div>

          ) : (

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">

              {/* Total Predictions */}
              <div className="bg-green-50 border border-green-100 rounded-2xl p-6 shadow-sm hover:shadow-lg transition">

                <div className="flex justify-between items-center">
                  <div className="bg-green-100 p-3 rounded-xl text-2xl">
                    🔍
                  </div>
                  <span className="text-xs text-green-700 font-semibold">
                    TOTAL
                  </span>
                </div>

                <h3 className="text-3xl font-bold text-green-900 mt-5">
                  {totalPredictions}
                </h3>

                <p className="text-gray-500 mt-1">
                  Total Predictions
                </p>

              </div>

              {/* Healthy Predictions */}
              <div className="bg-blue-50 border border-blue-100 rounded-2xl p-6 shadow-sm hover:shadow-lg transition">

                <div className="flex justify-between items-center">
                  <div className="bg-blue-100 p-3 rounded-xl text-2xl">
                    🌿
                  </div>
                  <span className="text-xs text-blue-700 font-semibold">
                    HEALTHY
                  </span>
                </div>

                <h3 className="text-3xl font-bold text-blue-900 mt-5">
                  {healthyPredictions}
                </h3>

                <p className="text-gray-500 mt-1">
                  Healthy Predictions
                </p>

              </div>

              {/* Disease Predictions */}
              <div className="bg-red-50 border border-red-100 rounded-2xl p-6 shadow-sm hover:shadow-lg transition">

                <div className="flex justify-between items-center">
                  <div className="bg-red-100 p-3 rounded-xl text-2xl">
                    🦠
                  </div>
                  <span className="text-xs text-red-700 font-semibold">
                    DISEASE
                  </span>
                </div>

                <h3 className="text-3xl font-bold text-red-900 mt-5">
                  {diseasePredictions}
                </h3>

                <p className="text-gray-500 mt-1">
                  Disease Predictions
                </p>

              </div>

              {/* Average Confidence */}
              <div className="bg-purple-50 border border-purple-100 rounded-2xl p-6 shadow-sm hover:shadow-lg transition">

                <div className="flex justify-between items-center">
                  <div className="bg-purple-100 p-3 rounded-xl text-2xl">
                    📊
                  </div>
                  <span className="text-xs text-purple-700 font-semibold">
                    AVERAGE
                  </span>
                </div>

                <h3 className="text-3xl font-bold text-purple-900 mt-5">
                  {averageConfidence}%
                </h3>

                <p className="text-gray-500 mt-1">
                  Average Confidence
                </p>

              </div>

            </div>

          )}

          <div className="mt-8 bg-green-950 text-white rounded-2xl p-7 md:p-9 flex flex-col md:flex-row justify-between items-center gap-5">

            <div>
              <h3 className="text-2xl font-bold text-green-300">
                Keep Your Crops Healthy 🌱
              </h3>

              <p className="text-green-100 mt-2">
                Analyze crop images and monitor your prediction history.
              </p>
            </div>

            <a
              href="#upload"
              className="bg-green-500 hover:bg-green-600 px-7 py-3 rounded-xl font-bold whitespace-nowrap transition"
            >
              New Prediction →
            </a>

          </div>

        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-6 md:px-12 bg-green-50">

        <div className="max-w-7xl mx-auto">

          <div className="text-center mb-14">

            <p className="text-green-700 font-bold tracking-widest mb-3">
              OUR FEATURES
            </p>

            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Smart Features for Better Farming
            </h2>

            <p className="text-gray-600 max-w-2xl mx-auto">
              CropGuard AI combines machine learning and simple
              technology to support smarter crop monitoring.
            </p>

          </div>

          <div className="grid md:grid-cols-3 gap-8">

            <div className="bg-white p-8 rounded-2xl border border-green-100 hover:shadow-xl transition">
              <div className="text-5xl mb-5">🔍</div>
              <h3 className="text-xl font-bold text-green-900 mb-3">
                AI Disease Detection
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Upload a crop leaf image and let the AI model analyze it
                to predict a possible plant disease.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-green-100 hover:shadow-xl transition">
              <div className="text-5xl mb-5">📊</div>
              <h3 className="text-xl font-bold text-green-900 mb-3">
                Prediction Confidence
              </h3>
              <p className="text-gray-600 leading-relaxed">
                View the model confidence score along with predicted
                crop and disease information.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-green-100 hover:shadow-xl transition">
              <div className="text-5xl mb-5">📄</div>
              <h3 className="text-xl font-bold text-green-900 mb-3">
                PDF Reports
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Generate and download reports containing prediction
                details, symptoms and prevention tips.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* Upload Section */}
      <section id="upload" className="py-20 px-6 md:px-12 bg-white">

        <div className="max-w-5xl mx-auto">

          <div className="text-center mb-12">

            <p className="text-green-700 font-bold tracking-widest mb-3">
              AI CROP ANALYSIS
            </p>

            <h2 className="text-3xl md:text-4xl font-bold text-green-950 mb-4">
              Upload Your Crop Image
            </h2>

            <p className="text-gray-600 max-w-2xl mx-auto">
              Select a clear image of a crop leaf to get an AI-based
              disease prediction.
            </p>

          </div>

          <div className="bg-green-50 rounded-3xl shadow-xl p-6 md:p-10 border border-green-100">

            <div className="border-2 border-dashed border-green-300 rounded-2xl p-8 md:p-12 text-center bg-white">

              <div className="text-6xl mb-5">🌿</div>

              <h3 className="text-xl font-bold text-green-900 mb-3">
                Choose a Crop Image
              </h3>

              <p className="text-gray-500 text-sm mb-6">
                Supported formats: JPG, PNG and WEBP. Maximum size: 5 MB.
              </p>

              <label className="inline-block bg-green-700 hover:bg-green-800 text-white px-7 py-3 rounded-xl font-bold cursor-pointer transition">

                Choose Image

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />

              </label>

              {selectedImage && (

                <div className="mt-8">

                  <img
                    src={selectedImage}
                    alt="Selected crop"
                    className="max-h-72 mx-auto rounded-xl shadow-md object-contain"
                  />

                  <p className="text-green-800 font-semibold mt-4 break-all">
                    {fileName}
                  </p>

                  <button
                    onClick={removeImage}
                    className="text-red-600 hover:text-red-800 text-sm font-semibold mt-3"
                  >
                    Remove Image
                  </button>

                </div>

              )}

            </div>

            {error && (
              <div className="mt-5 bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl">
                {error}
              </div>
            )}

            <div className="text-center mt-8">

              <button
                onClick={handleUpload}
                disabled={!selectedFile || loading}
                className="bg-green-700 hover:bg-green-800 disabled:bg-gray-400 disabled:cursor-not-allowed text-white px-10 py-4 rounded-xl font-bold text-lg shadow-lg transition"
              >
                {loading ? 'Analyzing Image...' : '🔍 Detect Disease'}
              </button>

              {loading && (
                <p className="text-green-700 text-sm mt-4">
                  Please wait while our AI model analyzes your image.
                </p>
              )}

            </div>

          </div>
        </div>
      </section>

      {/* Prediction Result */}
      {uploadResult && (

        <section id="result" className="py-20 px-6 md:px-12 bg-green-50">

          <div className="max-w-5xl mx-auto">

            <div className="text-center mb-10">
              <p className="text-green-700 font-bold tracking-widest mb-3">
                ANALYSIS COMPLETED
              </p>

              <h2 className="text-3xl md:text-4xl font-bold text-green-950">
                🌱 Prediction Result
              </h2>
            </div>

            <div className="bg-white border border-green-200 rounded-3xl p-6 md:p-10 shadow-lg">

              <div className="grid md:grid-cols-2 gap-8 items-center">

                <div>

                  <p className="text-sm text-green-700 font-bold mb-2">
                    PREDICTED CROP
                  </p>

                  <h3 className="text-2xl font-bold text-green-950 mb-6">
                    {diseaseInfo?.crop || 'Unknown'}
                  </h3>

                  <p className="text-sm text-green-700 font-bold mb-2">
                    PREDICTED DISEASE
                  </p>

                  <h3 className="text-2xl font-bold text-green-950 mb-6">
                    {diseaseInfo?.disease ||
                      formatClassName(uploadResult.predicted_class)}
                  </h3>

                  <p className="text-sm text-green-700 font-bold mb-2">
                    MODEL CONFIDENCE
                  </p>

                  <div className="flex items-center gap-4">

                    <div className="flex-1 bg-green-200 rounded-full h-4 overflow-hidden">

                      <div
                        className="bg-green-600 h-4 rounded-full"
                        style={{
                          width: `${Math.min(
                            Math.max(Number(uploadResult.confidence) || 0, 0),
                            100
                          )}%`
                        }}
                      />

                    </div>

                    <span className="text-xl font-bold text-green-800">
                      {uploadResult.confidence}%
                    </span>

                  </div>

                </div>

                <div className="bg-green-50 rounded-2xl p-6">

                  <h3 className="text-xl font-bold text-green-900 mb-4">
                    📋 Prediction Summary
                  </h3>

                  <p className="text-gray-600 leading-relaxed">
                    The AI model has analyzed the uploaded crop image
                    and generated a prediction based on its learned
                    image patterns.
                  </p>

                  <p className="text-sm text-gray-500 mt-4">
                    Image: {fileName}
                  </p>

                  <button
                    onClick={downloadPDF}
                    className="mt-6 w-full bg-green-700 hover:bg-green-800 text-white py-3 rounded-xl font-bold transition"
                  >
                    📄 Download PDF Report
                  </button>

                </div>

              </div>

              <div className="grid md:grid-cols-2 gap-6 mt-8">

                <div className="bg-green-50 rounded-2xl p-6">

                  <h3 className="text-lg font-bold text-green-900 mb-4">
                    🩺 Symptoms
                  </h3>

                  {diseaseInfo?.symptoms?.length > 0 ? (
                    <ul className="list-disc pl-5 space-y-2 text-gray-600">
                      {diseaseInfo.symptoms.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-500">
                      No symptom information available.
                    </p>
                  )}

                </div>

                <div className="bg-green-50 rounded-2xl p-6">

                  <h3 className="text-lg font-bold text-green-900 mb-4">
                    🛡 Prevention and Care
                  </h3>

                  {diseaseInfo?.prevention?.length > 0 ? (
                    <ul className="list-disc pl-5 space-y-2 text-gray-600">
                      {diseaseInfo.prevention.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-500">
                      No prevention information available.
                    </p>
                  )}

                </div>

              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-5 mt-8">

                <h3 className="font-bold text-yellow-800 mb-2">
                  ⚠ Important Disclaimer
                </h3>

                <p className="text-sm text-yellow-800 leading-relaxed">
                  AI predictions are informational and may not always
                  be accurate. Model confidence does not guarantee
                  that a disease is present. Consult an agricultural
                  expert before making important crop-treatment decisions.
                </p>

              </div>

            </div>
          </div>
        </section>
      )}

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

          {historyLoading ? (

            <div className="bg-green-50 rounded-2xl p-10 text-center">
              <p className="text-green-800 font-semibold">
                Loading prediction history...
              </p>
            </div>

          ) : predictionHistory.length === 0 ? (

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

      {/* About */}
      <section id="about" className="bg-green-50 py-20 px-6 md:px-12">

        <div className="max-w-6xl mx-auto">

          <div className="grid md:grid-cols-2 gap-12 items-center">

            <div>

              <p className="text-green-700 font-bold tracking-widest mb-3">
                ABOUT THE PROJECT
              </p>

              <h2 className="text-3xl md:text-4xl font-bold text-green-950 mb-6">
                About CropGuard AI
              </h2>

              <p className="text-gray-600 leading-relaxed mb-5">
                CropGuard AI is an AI-powered crop disease detection
                project designed to help identify possible plant
                diseases through image analysis.
              </p>

              <p className="text-gray-600 leading-relaxed mb-5">
                The project uses a deep learning image classification
                model to analyze crop leaf images and predict a
                possible disease category.
              </p>

              <p className="text-gray-600 leading-relaxed">
                It also provides useful information about symptoms
                and prevention, helping users understand the prediction.
              </p>

            </div>

            <div className="bg-green-900 text-white rounded-3xl p-8 md:p-10 shadow-xl">

              <div className="text-6xl mb-6">🌾</div>

              <h3 className="text-2xl font-bold text-green-300 mb-5">
                Our Mission
              </h3>

              <p className="text-green-100 leading-relaxed text-lg">
                Encourage smarter farming through artificial intelligence.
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
