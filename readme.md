# Barcode Scanner

A browser demo that reads a barcode with your camera and looks up the product in Open Food Facts. After a scan, it freezes the camera frame and shows the product name, brand, size, and photo when available.

## Architecture

![Camera frames are decoded in the browser with barcode-detector and ZXing-C++. The app sends the decoded barcode to Open Food Facts and displays the product details.](./barcode-architecture.svg)

- **Camera.** The browser asks for permission and uses `getUserMedia()` to stream live video into the page. This browser API requires HTTPS or localhost. [MDN camera API guide](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- **Barcode detection.** The app imports the `barcode-detector` ponyfill, a JavaScript implementation it can use directly across browsers. Calling `detect(video)` gives the app the decoded value and barcode format. [barcode-detector documentation](https://github.com/Sec-ant/barcode-detector#readme)
- **Decoder.** ZXing-C++ reads barcode patterns locally in the browser. `zxing-wasm` packages that decoder as [WebAssembly](https://developer.mozilla.org/en-US/docs/WebAssembly), a format browsers can execute. The library loads `zxing_reader.wasm` from the jsDelivr content delivery network at runtime. [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) · [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) · [jsDelivr package](https://www.jsdelivr.com/package/npm/zxing-wasm)
- **Product lookup.** The app makes an HTTPS `GET` request to `/api/v3.6/product/{barcode}` on Open Food Facts, a public food-product database. Camera frames stay in the browser. Open Food Facts allows the page to read the JSON response through CORS, the browser mechanism for sharing responses across origins. [Open Food Facts API](https://openfoodfacts.github.io/openfoodfacts-server/api/) · [MDN CORS guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- **Build and hosting.** Vite runs the local development server and builds the static app. GitHub Pages serves that build. [Vite guide](https://vite.dev/guide/) · [GitHub Pages docs](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- **API testing.** Bruno is a desktop API client. We used it to send a sample barcode and inspect the response before adding the browser integration. [Bruno docs](https://docs.usebruno.com/)

## AI prompt history

### Original prompts (gpt-5.6-luna)

1. i'd like to setup a demo page that makes use of https://github.com/Sec-ant/barcode-detector . the demo should open the webcam and capture the number of a barcod evia the webcam image.

2. let's add a workflow for github pages that allows us to run the build process during deployment.

3. on mobile, the webcam image appears mirrored, and that's a problem to fix

4. remove 90% of the text and leave only the essentials for functionality. then restyle the scanner using design.md

5. the scanner should not animate initially. instead we should only show a start button that enables the camera. then once the camera is started, we can show the full scanner animating

6. we don't need to say "OFF" and "CAMERA OFF". that's repetitive. also once a value is detected. the camera should turn off again.

7. when a value is detected, we can capture the successful camera frame and persist it in the camera area, like a freeze frame. in this way the context of the detection remains

### December 8, 2026

8. assuming that we use the barcode scanner to get a number, and then send that number to the open food facts api, we can likely show information about the product.

   [https://openfoodfacts.github.io/openfoodfacts-server/api/](https://openfoodfacts.github.io/openfoodfacts-server/api/)

   i would l like to test this in bruno first. can you setup a working product search in bruno with the computer use

9. ok, given that this test succeeded, we may be able to integrate it into the barcode repo. however i'm not certain whether we will have to setup a backend relay on account of cors.

10. good, let's make an svg showing a simple architecture diagram describing how the api, the barcode-detector library, and its associated models operate

11. update the readme with links to the relevant libraries and tools mentioned in the architecture diagram, so as to inform beginners about these components. update the prompt history with our edits from today
