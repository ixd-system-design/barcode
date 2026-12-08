import './style.css'
import { BarcodeDetector } from 'barcode-detector/ponyfill'

const productEndpoint = 'https://world.openfoodfacts.org/api/v3.6/product/'
const productFields = 'product_name,brands,quantity,image_front_url,nutrition.aggregated_set'
const nutritionBases = new Map([
  ['100g', '100 g'],
  ['100ml', '100 mL'],
  ['serving', 'serving'],
  ['1kg', '1 kg'],
])
const nutritionRows = [
  ['energy-kcal', 'Energy'],
  ['fat', 'Fat'],
  ['saturated-fat', 'Saturated fat'],
  ['carbohydrates', 'Carbohydrates'],
  ['sugars', 'Sugars'],
  ['fiber', 'Fibre'],
  ['proteins', 'Protein'],
  ['salt', 'Salt'],
]
const nutrientNumber = new Intl.NumberFormat('en', { maximumSignificantDigits: 5 })

document.querySelector('#app').innerHTML = `
<main class="app">
  <header><a href="/">BARCODE SCANNER</a></header>
  <section class="scanner">
    <div class="camera-panel"><div class="camera-frame" id="camera-frame"><video id="video" autoplay muted playsinline></video><canvas id="freeze-frame" aria-hidden="true"></canvas><div class="scan-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="scan-line" aria-hidden="true"></div><div class="placeholder" id="placeholder"></div></div><div class="controls"><span id="status" class="status"></span><button id="start-button" class="button primary" type="button">START CAMERA</button></div></div>
    <aside class="result-panel">
      <p class="label">DETECTED VALUE</p><output id="result" aria-live="polite">—</output><p id="format" class="format">—</p>
      <p id="product-status" class="product-status" role="status" hidden></p>
      <div id="product" class="product" hidden>
        <h2 id="product-name"></h2>
        <p id="product-details" hidden></p>
        <img id="product-image" alt="" hidden>
        <section class="nutrition" aria-labelledby="nutrition-heading">
          <h3 id="nutrition-heading">Nutrition</h3>
          <p id="nutrition-basis"></p>
          <dl id="nutrition-values" hidden></dl>
        </section>
      </div>
    </aside>
  </section>
</main>`

const video = document.querySelector('#video')
const startButton = document.querySelector('#start-button')
const placeholder = document.querySelector('#placeholder')
const cameraFrame = document.querySelector('#camera-frame')
const freezeFrame = document.querySelector('#freeze-frame')
const status = document.querySelector('#status')
const result = document.querySelector('#result')
const format = document.querySelector('#format')
const productStatus = document.querySelector('#product-status')
const productPanel = document.querySelector('#product')
const productName = document.querySelector('#product-name')
const productDetails = document.querySelector('#product-details')
const productImage = document.querySelector('#product-image')
const nutritionBasis = document.querySelector('#nutrition-basis')
const nutritionValues = document.querySelector('#nutrition-values')
let stream
let scanning = false
let detector
let productRequest

function setProductStatus(message) {
  productStatus.textContent = message
  productStatus.hidden = !message
}

function clearProduct() {
  productRequest?.abort()
  productPanel.hidden = true
  productImage.hidden = true
  productImage.removeAttribute('src')
  setProductStatus('')
}

productImage.addEventListener('error', () => { productImage.hidden = true })

function renderNutrition(nutrition) {
  const basis = nutritionBases.get(nutrition?.per)
  nutritionValues.replaceChildren()

  if (basis) {
    for (const [id, label] of nutritionRows) {
      const nutrient = nutrition.nutrients?.[id]
      if (!Number.isFinite(nutrient?.value) || !nutrient.unit || nutrient.source === 'estimate') continue

      const row = document.createElement('div')
      const name = document.createElement('dt')
      const amount = document.createElement('dd')
      name.textContent = label
      amount.textContent = `${nutrient.modifier ?? ''}${nutrientNumber.format(nutrient.value)} ${nutrient.unit}`
      row.append(name, amount)
      nutritionValues.append(row)
    }
  }

  const hasValues = nutritionValues.childElementCount > 0
  const preparation = nutrition?.preparation === 'prepared' ? ' (as prepared)' : ''
  nutritionBasis.textContent = hasValues ? `Per ${basis}${preparation}` : 'Nutrition data unavailable.'
  nutritionValues.hidden = !hasValues
}

async function lookupProduct(barcode) {
  if (!/^(?:[0-9]{8}|[0-9]{12,14})$/.test(barcode)) return

  const request = new AbortController()
  productRequest = request
  setProductStatus('Looking up product…')

  try {
    const url = new URL(barcode, productEndpoint)
    url.searchParams.set('fields', productFields)
    const response = await fetch(url, {
      headers: { 'X-User-Agent': 'BarcodeScanner/0.1 (https://github.com/nsitu/barcode)' },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
    })
    if (request.signal.aborted) return
    if (response.status === 404) {
      setProductStatus('Product not found in Open Food Facts.')
      return
    }
    if (!response.ok) throw new Error(`Open Food Facts returned ${response.status}`)

    const data = await response.json()
    if (request.signal.aborted) return
    if (data.result?.id === 'product_not_found') {
      setProductStatus('Product not found in Open Food Facts.')
      return
    }
    if (!data.product) throw new Error('Open Food Facts returned no product data')

    const { product_name, brands, quantity, image_front_url, nutrition } = data.product
    productName.textContent = product_name?.trim() || 'Unnamed product'
    productDetails.textContent = [brands?.trim(), quantity?.trim()].filter(Boolean).join(' · ')
    productDetails.hidden = !productDetails.textContent
    if (image_front_url?.startsWith('https://images.openfoodfacts.org/')) {
      productImage.src = image_front_url
      productImage.hidden = false
    }
    renderNutrition(nutrition?.aggregated_set)
    productPanel.hidden = false
    setProductStatus('Product found in Open Food Facts.')
  } catch {
    if (!request.signal.aborted) setProductStatus('Could not load product details.')
  } finally {
    if (productRequest === request) productRequest = undefined
  }
}

const setStatus = (value) => { status.textContent = value; status.classList.toggle('active', value === 'SCANNING') }
const clearFreezeFrame = () => { freezeFrame.classList.remove('visible'); freezeFrame.width = 0; freezeFrame.height = 0 }
const captureFreezeFrame = () => {
  freezeFrame.width = video.videoWidth
  freezeFrame.height = video.videoHeight
  freezeFrame.getContext('2d').drawImage(video, 0, 0, freezeFrame.width, freezeFrame.height)
  freezeFrame.classList.add('visible')
}
const scan = async () => {
  if (!scanning || video.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA) { if (scanning) requestAnimationFrame(scan); return }
  try {
    const detections = await detector.detect(video)
    if (detections.length) {
      const detected = detections[0]
      result.textContent = detected.rawValue
      format.textContent = detected.format.replaceAll('_', ' ').toUpperCase()
      captureFreezeFrame()
      scanning = false
      stream?.getTracks().forEach((track) => track.stop())
      video.srcObject = null
      cameraFrame.classList.remove('active')
      placeholder.hidden = false
      startButton.textContent = 'START CAMERA'
      setStatus('FOUND')
      void lookupProduct(detected.rawValue)
    }
  } catch (error) { console.error('Barcode detection failed:', error) }
  if (scanning) requestAnimationFrame(scan)
}

startButton.addEventListener('click', async () => {
  if (scanning) { scanning = false; stream?.getTracks().forEach((track) => track.stop()); video.srcObject = null; placeholder.hidden = false; cameraFrame.classList.remove('active'); startButton.textContent = 'START CAMERA'; setStatus(''); return }
  try {
    clearFreezeFrame()
    clearProduct()
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    video.srcObject = stream; await video.play(); detector ??= new BarcodeDetector(); scanning = true; placeholder.hidden = true; cameraFrame.classList.add('active'); startButton.textContent = 'STOP CAMERA'; setStatus('SCANNING'); result.textContent = '—'; format.textContent = '—'; requestAnimationFrame(scan)
  } catch (error) { console.error(error); result.textContent = 'ERROR'; format.textContent = error.name === 'NotAllowedError' ? 'ALLOW CAMERA ACCESS' : 'USE HTTPS OR LOCALHOST'; setStatus('ERROR') }
})
