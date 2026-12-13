// Kopierar textläsningen (Tesseract.js, öppen källkod) till public/ocr, så att telefonen
// hämtar den från appens egen adress och inte från någon annan tjänst.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
const out = 'public/ocr';
mkdirSync(out, { recursive: true });
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`);
for (const f of readdirSync('node_modules/tesseract.js-core')) if (/-lstm\.wasm\.js$/.test(f)) copyFileSync(`node_modules/tesseract.js-core/${f}`, `${out}/${f}`);
copyFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/eng.traineddata.gz`);
console.log('OCR-filer kopierade till', out);
