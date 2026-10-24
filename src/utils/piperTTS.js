import {
  generatePiperSpeech,
  isPiperVoiceReady,
  preloadPiperVoice,
} from "./localPiper";

const VOICE_MAP = {
  "ar-SA": {
    male: { id: "ar_JO-kareem-medium", name: "Kareem (Jordanian Arabic)" },
  },
  "ar-EG": {
    male: { id: "ar_JO-kareem-medium", name: "Kareem (Jordanian Arabic)" },
  },
  "hi-IN": {
    male:   { id: "hi_IN-pratham-medium", name: "Pratham" },
    female: { id: "hi_IN-priyamvada-medium", name: "Priyamvada" },
  },
  "bn-IN": {
    single: { id: "bn_BD-google-medium", name: "Bengali (Bangladesh)" },
  },
  "en-US": {
    male:   { id: "en_US-hfc_male-medium",   name: "James" },
    female: { id: "en_US-hfc_female-medium",  name: "Emily" },
  },
  "en-GB": {
    male:   { id: "en_GB-alan-medium",        name: "Alan" },
    female: { id: "en_GB-jenny_dioco-medium", name: "Jenny" },
  },
  "en-AU": {
    male:   { id: "en_US-ryan-medium",        name: "Ryan (US English)" },
    female: { id: "en_US-amy-medium",         name: "Amy (US English)" },
  },
  "en-IN": {
    male:   { id: "en_US-kusal-medium",       name: "Kusal (US English)" },
    female: { id: "en_US-kristin-medium",     name: "Kristin (US English)" },
  },
  "it-IT": {
    male:   { id: "it_IT-riccardo-x_low", name: "Riccardo" },
    female: { id: "it_IT-serena-medium", name: "Serena" },
  },
  "pt-BR": {
    single: { id: "pt_BR-faber-medium", name: "Brazilian Portuguese" },
  },
  "pt-PT": {
    single: { id: "pt_PT-tugão-medium", name: "European Portuguese" },
  },
  "da-DK": {
    single: { id: "da_DK-talesyntese-medium", name: "Danish" },
  },
  "sv-SE": {
    single: { id: "sv_SE-nst-medium", name: "Swedish" },
  },
  "nb-NO": {
    single: { id: "no_NO-talesyntese-medium", name: "Norwegian Bokmål" },
  },
  "tr-TR": {
    single: { id: "tr_TR-dfki-medium", name: "Turkish" },
  },
  "fi-FI": {
    male: { id: "fi_FI-harri-medium", name: "Harri" },
  },
  "el-GR": {
    single: { id: "el_GR-joy-medium", name: "Greek" },
  },
  "cs-CZ": {
    male:   { id: "cs_CZ-jirka-medium", name: "Jirka" },
    female: { id: "cs_CZ-kasandra-medium", name: "Kasandra" },
  },
  "ro-RO": {
    male: { id: "ro_RO-mihai-medium", name: "Mihai" },
  },
  "bg-BG": {
    male: { id: "bg_BG-dimitar-medium", name: "Dimitar" },
  },
  "sk-SK": {
    female: { id: "sk_SK-lili-medium", name: "Lili" },
  },
  "sl-SI": {
    male: { id: "sl_SI-artur-medium", name: "Artur" },
  },
  "sr-RS": {
    single: { id: "sr_RS-serbski_institut-medium", name: "Serbian" },
  },
  "lv-LV": {
    male: { id: "lv_LV-aivars-medium", name: "Aivars" },
  },
  "et-EE": {
    single: { id: "et_EE-news-medium", name: "Estonian" },
  },
  "cy-GB": {
    male:   { id: "cy_GB-gwryw_gogleddol-medium", name: "Gogleddol" },
    female: { id: "cy_GB-bu_tts-medium", name: "Bu TTS" },
  },
  "eu-ES": {
    male:   { id: "eu_ES-antton-medium", name: "Antton" },
    female: { id: "eu_ES-maider-medium", name: "Maider" },
  },
  "ka-GE": {
    single: { id: "ka_GE-natia-medium", name: "Georgian" },
  },
  "lb-LU": {
    female: { id: "lb_LU-marylux-medium", name: "Marylux" },
  },
  "te-IN": {
    male:   { id: "te_IN-venkatesh-medium", name: "Venkatesh" },
    female: { id: "te_IN-padmavathi-medium", name: "Padmavathi" },
  },
  "mr-IN": {
    single: { id: "mr_IN-google-medium", name: "Marathi" },
  },
  "ml-IN": {
    male:   { id: "ml_IN-arjun-medium", name: "Arjun" },
    female: { id: "ml_IN-meera-medium", name: "Meera" },
  },
  "ko-KR": {
    single: { id: "ko_KR-kss-medium", name: "Korean" },
  },
  "vi-VN": {
    single: { id: "vi_VN-vais1000-medium", name: "Vietnamese" },
  },
  "id-ID": {
    single: { id: "id_ID-news_tts-medium", name: "Indonesian" },
  },
  "ne-NP": {
    single: { id: "ne_NP-chitwan-medium", name: "Nepali" },
  },
  "ur-PK": {
    male:   { id: "ur_PK-fasih-medium", name: "Fasih" },
    female: { id: "ur_PK-aegis_female-medium", name: "Aegis" },
  },
  "sw-KE": {
    single: { id: "sw_CD-lanfrica-medium", name: "Swahili (DR Congo)" },
  },
  "de-DE": {
    male:   { id: "de_DE-thorsten-medium",    name: "Thorsten" },
    female: { id: "de_DE-eva_k-x_low",       name: "Eva" },
  },
  "fr-FR": {
    male:   { id: "fr_FR-tom-medium",         name: "Tom" },
    female: { id: "fr_FR-siwis-medium",       name: "Siwis" },
  },
  "es-ES": {
    male:   { id: "es_ES-davefx-medium",      name: "Dave" },
    female: { id: "es_ES-sharvard-medium",    name: "Sharvard" },
  },
  "es-MX": {
    male:   { id: "es_MX-ald-medium",         name: "Aldo" },
    female: { id: "es_MX-claude-high",        name: "Claude" },
  },
  "ru-RU": {
    male:   { id: "ru_RU-ruslan-medium",      name: "Ruslan" },
    female: { id: "ru_RU-irina-medium",       name: "Irina" },
  },
  "nl-NL": {
    male:   { id: "nl_NL-mls_7432-low",      name: "Willem" },
    female: { id: "nl_NL-mls-medium",         name: "Fenna" },
  },
  "nl-BE": {
    male:   { id: "nl_BE-rdh-medium",         name: "Ruben" },
    female: { id: "nl_BE-nathalie-medium",    name: "Nathalie" },
  },
  "pl-PL": {
    male:   { id: "pl_PL-darkman-medium",     name: "Marek" },
    female: { id: "pl_PL-gosia-medium",       name: "Gosia" },
  },
  "uk-UA": {
    male:   { id: "uk_UA-oleksa-high", name: "Oleksa" },
    female: { id: "uk_UA-tetiana-high", name: "Tetiana" },
  },
  "hu-HU": {
    male:   { id: "hu_HU-imre-medium",        name: "Imre" },
    female: { id: "hu_HU-anna-medium",        name: "Anna" },
  },
  "ca-ES": {
    male:   { id: "ca_ES-upc_pau-x_low",     name: "Pau" },
    female: { id: "ca_ES-upc_ona-medium",     name: "Ona" },
  },
  "is-IS": {
    male:   { id: "is_IS-steinn-medium",      name: "Steinn" },
    female: { id: "is_IS-ugla-medium",        name: "Ugla" },
  },
  "fa-IR": {
    male:   { id: "fa_IR-amir-medium",        name: "Amir" },
    female: { id: "fa_IR-gyro-medium",        name: "Gyro" },
  },
  "kk-KZ": {
    male:   { id: "kk_KZ-issai-high",        name: "Issai" },
    female: { id: "kk_KZ-raya-x_low",        name: "Raya" },
  },
};

// ─── WAV result cache (reuse speak result for download) ─────────
let lastResult = { voiceId: null, text: null, blob: null };

// ─── Public API ─────────────────────────────────────────────────

export function getPiperVoiceId(langCode, voiceType) {
  const entry = VOICE_MAP[langCode];
  if (!entry || (voiceType !== "male" && voiceType !== "female")) return null;
  const voice = entry[voiceType] || entry.single || entry.male || entry.female;
  return voice ? voice.id : null;
}

export function hasPiperVoice(langCode) {
  return !!VOICE_MAP[langCode];
}

export function getPiperLanguages() {
  return Object.keys(VOICE_MAP);
}

export function getPiperVoiceInfo(langCode) {
  const entry = VOICE_MAP[langCode];
  if (!entry) return null;
  const info = {
    male: entry.male ? entry.male.name : null,
    female: entry.female ? entry.female.name : null,
  };
  if (entry.single) info.single = entry.single.name;
  return info;
}

export async function generateSpeech(text, voiceId, onProgress) {
  if (lastResult.voiceId === voiceId && lastResult.text === text && lastResult.blob) {
    return lastResult.blob;
  }
  const blob = await generatePiperSpeech(text, voiceId, onProgress);
  lastResult = { voiceId, text, blob };
  return blob;
}

export function preloadVoice(voiceId) {
  return preloadPiperVoice(voiceId);
}

export function preloadLanguageVoices(langCode, voiceType = "male") {
  const entry = VOICE_MAP[langCode];
  if (!entry) return Promise.resolve(null);
  return preloadVoice((entry[voiceType] || entry.single || entry.male || entry.female)?.id);
}

export function isVoiceReady(voiceId) {
  return isPiperVoiceReady(voiceId);
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
}

export function playBlob(blob) {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.onended = () => URL.revokeObjectURL(url);
  audio.onerror = () => URL.revokeObjectURL(url);
  return audio;
}
