// My News Tab is BYOK (bring your own key) and has no backend server.
//
// The user's OpenAI key is saved in Settings and kept in chrome.storage.local.
// Only the background service worker reads it to call OpenAI directly.
// Built-in news, stocks, sports and weather widgets remain keyless.
export {};
