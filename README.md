# Getting Started with Create React App

SunAI includes an in-browser image/PDF text scanner. Choose an image (JPEG,
PNG, WebP, GIF, or BMP) or PDF in the scanner above the text box; extracted
text is appended to the editor and its detected language is selected
automatically. Images are limited to 12 MB and PDFs to 50 MB. PDFs with
embedded text are read directly; scanned PDFs use OCR on up to five pages.

`npm start` and `npm run build` copy the Tesseract worker/WASM and PDF.js worker
from the installed dependencies into `public/tesseract` and `public/pdfjs`.
OCR language data is fetched by the browser from `tessdata.projectnaptha.com`.
The scanner detects supported writing systems automatically; OCR quality still
depends on image clarity and the language's available Tesseract trained data.

## Browser-local speech voices

Piper voices generate speech in the browser for supported languages. The
selected voice model is downloaded from Hugging Face on first use and cached
locally; text-to-speech inference then runs on the user's device. Voice model
availability and regional accents vary by language. Languages without a
compatible Piper voice continue to use the existing fallback.

Voice effects include an optional Clear voice setting for Piper audio. It uses
light speech equalization and gentle level compression for playback and
downloads; it is off by default and is unavailable for browser-only fallback
voices. On devices reporting four or fewer CPU threads, Piper models load on
first use instead of preloading in the background. Image/PDF OCR code is loaded
only when a scan is requested to reduce the initial app download.

Text translation uses the online MyMemory service. The source language is
detected automatically; select a source language manually when the text is
ambiguous (for example, Hindi and Marathi both use Devanagari). Translation
availability, limits, and supported language pairs depend on that service.

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

The page will reload when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can't go back!**

If you aren't satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you're on your own.

You don't have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn't feel obligated to use this feature. However we understand that this tool wouldn't be useful if you couldn't customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)