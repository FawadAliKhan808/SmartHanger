import Groq from 'groq-sdk';

const apiKey = import.meta.env.VITE_GROQ_API_KEY;

if (!apiKey) {
    throw new Error('Missing Groq environment variables');
}

export const groq = new Groq({
    apiKey,
    dangerouslyAllowBrowser: true // Required since we are running in Vite frontend
});
